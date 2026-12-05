/**
 * Headers de seguridad de las respuestas del front en producción (auditoría
 * 2.2). En desarrollo no van: Vite necesita eval e inyecciones que la CSP
 * rompería.
 *
 * La CSP lista los únicos orígenes de los que el navegador puede cargar
 * scripts, conectarse, mostrar imágenes o fuentes y abrir iframes. Si se suma
 * un servicio externo (un SDK, un widget, otro bucket) hay que agregarlo acá.
 *
 * Arranca en **Report-Only**, como pide la auditoría: no bloquea nada y la
 * consola del navegador muestra qué la violaría. Con NUXT_CSP_ENFORCE=true la
 * versión con 'unsafe-inline' (Nuxt inyecta scripts inline) pasa a obligatoria
 * y la estricta, sin 'unsafe-inline', queda informando. Mientras el token viva
 * en localStorage, pasarla a obligatoria es el paso siguiente.
 *
 * nginx no agrega headers propios para el front (ver la sección AWS de la
 * auditoría): si algún día los agrega, sacar los repetidos de un lado.
 */

const originOf = (url: string | undefined) => {
  try {
    return url ? new URL(url).origin : "";
  } catch {
    return "";
  }
};

const join = (...parts: string[]) =>
  [...new Set(parts.filter(Boolean))].join(" ");

const GOOGLE_ANALYTICS = [
  "https://www.googletagmanager.com",
  "https://*.google-analytics.com",
  "https://*.analytics.google.com",
];
/** reCAPTCHA v3 (composables/useCaptcha.ts): script, iframe invisible y verificación. */
const RECAPTCHA = ["https://www.google.com", "https://www.gstatic.com"];
const GOOGLE_FONTS_CSS = "https://fonts.googleapis.com";
const GOOGLE_FONTS_FILES = "https://fonts.gstatic.com";
/** URLs firmadas de S3 (documentos, fotos, audios y videos de los adjuntos). */
const S3 = ["https://*.s3.sa-east-1.amazonaws.com", "https://*.s3.amazonaws.com"];

/** Se llama desde nuxt.config después de cargar el .env: al importar todavía no existe. */
export function securityHeaders(): Record<string, string> {
  const api = originOf(process.env.NUXT_BASE_URL);
  const files = originOf(process.env.NUXT_BASE_URL_FILES);
  // socket.io sube de long-polling a WebSocket contra el mismo host de la API.
  const apiWs = api.replace(/^http/, "ws");

  const csp = (scriptSrc: string) =>
    [
      "default-src 'self'",
      `script-src ${scriptSrc}`,
      // Vuetify y los componentes inyectan estilos inline.
      `style-src ${join("'self'", "'unsafe-inline'", GOOGLE_FONTS_CSS)}`,
      // Fotos y logos (S3), vistas previas locales (blob) y QR/firmas (data).
      `img-src ${join("'self'", "data:", "blob:", api, files, ...S3, ...GOOGLE_ANALYTICS)}`,
      `font-src ${join("'self'", "data:", GOOGLE_FONTS_FILES)}`,
      `connect-src ${join("'self'", api, apiWs, files, ...S3, ...GOOGLE_ANALYTICS, "https://www.google.com")}`,
      // PDFs abiertos como blob, el iframe invisible de reCAPTCHA y el manual.
      `frame-src ${join("'self'", "blob:", files, ...S3, ...RECAPTCHA)}`,
      // Audios y videos de los adjuntos, y la grabación de notas de voz.
      `media-src ${join("'self'", "blob:", files, ...S3)}`,
      "worker-src 'self' blob:",
      "manifest-src 'self'",
      "object-src 'none'",
      "base-uri 'self'",
      "form-action 'self'",
      // 'self' y no 'none': el manual de usuario se muestra en un iframe propio.
      "frame-ancestors 'self'",
      api.startsWith("https:") ? "upgrade-insecure-requests" : "",
    ]
      .filter(Boolean)
      .join("; ");

  const scriptHosts = join("'self'", GOOGLE_ANALYTICS[0], ...RECAPTCHA);
  const relaxed = csp(`${scriptHosts} 'unsafe-inline'`);
  const strict = csp(scriptHosts);
  const enforce = process.env.NUXT_CSP_ENFORCE === "true";

  return {
    ...(enforce
      ? {
          "Content-Security-Policy": relaxed,
          "Content-Security-Policy-Report-Only": strict,
        }
      : { "Content-Security-Policy-Report-Only": relaxed }),
    "Strict-Transport-Security": "max-age=31536000; includeSubDomains",
    "X-Content-Type-Options": "nosniff",
    // SAMEORIGIN y no DENY: el manual de usuario se abre en un iframe propio.
    "X-Frame-Options": "SAMEORIGIN",
    "Referrer-Policy": "strict-origin-when-cross-origin",
    // La app del chofer usa la ubicación (checklists, OEA, incidentes), la
    // cámara (fotos de evidencia) y el micrófono (notas de voz).
    "Permissions-Policy":
      "camera=(self), microphone=(self), geolocation=(self), payment=(), usb=(), serial=(), bluetooth=()",
    "Cross-Origin-Opener-Policy": "same-origin-allow-popups",
  };
}
