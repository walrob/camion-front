<script setup lang="ts">
/**
 * Página pública "Seguridad" (auditoría, lineamiento Northar). Todo lo que
 * afirma está verificado; si algo cambia, cambiar esta página:
 *
 * - Base de datos: la RDS compartida `database-turnos` (sa-east-1), sin acceso
 *   público, cifrada con KMS y con backups de 35 días; verificado en AWS el
 *   2026-11-21, el 2026-11-29 y el 2026-12-05. El bucket `wr-camionex-files`
 *   es privado (Block Public Access), cifrado y con versionado y lifecycle de
 *   35 días: verificado y aplicado el 2026-12-05 (auditoría, H2).
 * - HTTPS: el sitio y la API sólo se sirven por https (nginx).
 * - Aislamiento por empresa: TenantRepository + tests de multiempresa (back).
 * - Contraseñas, bloqueo por intentos, filtraciones, 2FA, cierre de sesiones:
 *   back, módulo auth (auditoría fase 1).
 * - Archivos validados por contenido y links temporales: storage.service.
 * - Soporte sin acceso a los datos: ficha de soporte (auditoría 3.1).
 * - Registro de actividad: audit-log.interceptor (3.2).
 * - Sello de las planillas firmadas: seal.util (3.3). Papelera: módulo trash.
 * - Mis datos: data-export (3.4).
 * - El canal de reporte es el que publica /.well-known/security.txt.
 *
 * No promete plazos de restauración ni de respuesta: no están en los términos.
 */
definePageMeta({ layout: "public" });

const SECCIONES = [
  { id: "aislamiento", titulo: "Cada empresa ve sólo lo suyo" },
  { id: "acceso", titulo: "Quién puede entrar" },
  { id: "registros", titulo: "Registros que no se pueden tocar" },
  { id: "infraestructura", titulo: "Dónde se guardan los datos" },
  { id: "tus-datos", titulo: "Tus datos son tuyos" },
  { id: "reportar-vulnerabilidad", titulo: "Reportar una vulnerabilidad" },
  { id: "preguntas", titulo: "Preguntas frecuentes" },
];

const FAQ = [
  {
    p: "¿Otra empresa puede ver los datos de mi flota?",
    r: "No. Cada consulta al sistema se filtra por la empresa de quien la hace, y eso se resuelve en el servidor, no en la pantalla. Además, cuando se carga un dato que apunta a otro (un camión en un viaje, un chofer en un documento), el sistema verifica que ese otro dato también sea de tu empresa.",
  },
  {
    p: "¿El personal de CamioNex puede entrar a mi cuenta?",
    r: "No. Para responder una consulta de soporte vemos una ficha con el estado de la cuenta, qué está configurado (sólo sí o no), cuántos camiones, viajes o documentos hay y la lista de usuarios con sus roles. No vemos los viajes, los legajos ni los documentos, y cada vez que se consulta esa ficha queda registrado.",
  },
  {
    p: "¿Qué pasa si alguien consigue mi contraseña?",
    r: "Si activaste la verificación en dos pasos, con la contraseña sola no alcanza: también hace falta el código de la app de tu celular. Y si cambiás la contraseña, se cierran las sesiones abiertas en todos los demás dispositivos.",
  },
  {
    p: "¿Se puede modificar un checklist después de firmado?",
    r: "Desde el sistema, no. Y cada planilla firmada (checklist y OEA) queda con un sello que se calcula sobre su contenido: si alguien la cambiara por fuera del sistema, el sello deja de coincidir y se nota.",
  },
  {
    p: "¿Puedo llevarme mis datos si dejo de usar CamioNex?",
    r: "Sí, cuando quieras. Un administrador de la empresa descarga desde «Mis datos» una planilla por cada tabla, en Excel y en CSV, más los archivos originales que se subieron. Está disponible con cualquier plan, aunque la cuenta esté suspendida o dada de baja.",
  },
  {
    p: "¿Cómo reporto un problema de seguridad?",
    r: "Escribinos a info@northar.com.ar contando qué encontraste y cómo reproducirlo. Pedimos no acceder a datos de otras empresas ni afectar el servicio mientras lo probás.",
  },
];

useSeoMeta({
  title: "Seguridad: cómo protegemos los datos de tu flota",
  description:
    "Cómo protege CamioNex los datos de tu flota: aislamiento entre empresas, " +
    "verificación en dos pasos, registro de actividad, planillas selladas y " +
    "descarga completa de tus datos cuando quieras.",
  ogTitle: "Seguridad en CamioNex",
  ogDescription:
    "Quién puede ver tus datos, cómo se protege el acceso y cómo te los llevás.",
  ogType: "article",
  ogImage: `${SITIO.origen}${SITIO.imagenSocial}`,
  twitterCard: "summary_large_image",
});

useCanonical("/seguridad");

useDatosEstructurados({
  "@context": "https://schema.org",
  "@graph": [
    migasJsonLd([
      { nombre: "Inicio", ruta: "/" },
      { nombre: "Seguridad", ruta: "/seguridad" },
    ]),
    {
      "@type": "FAQPage",
      "@id": `${SITIO.origen}/seguridad#faq`,
      mainEntity: FAQ.map((f) => ({
        "@type": "Question",
        name: f.p,
        acceptedAnswer: { "@type": "Answer", text: f.r },
      })),
    },
  ],
});
</script>

<template>
  <LandingPaginaTema
    eyebrow="Seguridad"
    miga="Seguridad"
    titulo="Cómo protegemos los datos de tu flota"
    bajada="Viajes, legajos, documentos y planillas firmadas son información de
            tu empresa. Te contamos quién puede verla, cómo se protege el
            acceso y cómo te la llevás cuando quieras."
    :secciones="SECCIONES"
    cierre-titulo="Probalo con tus datos"
    cierre-texto="Treinta días de prueba con acceso completo, sin tarjeta. Y si
                  no te sirve, te llevás todo lo que cargaste."
  >
    <h2 id="aislamiento">1. Cada empresa ve sólo lo suyo</h2>
    <p>
      CamioNex es un sistema compartido por muchas empresas de transporte, y la
      primera regla es que ninguna vea lo de otra. No depende de que una
      pantalla esconda un botón:
    </p>
    <ul class="tema-items">
      <li>
        <span>
          <strong>Cada consulta se filtra en el servidor</strong> por la empresa
          de quien la hace.
        </span>
      </li>
      <li>
        <span>
          <strong>Las referencias se verifican.</strong> Si un viaje apunta a un
          camión o un documento a un chofer, el sistema comprueba que sean de tu
          empresa antes de guardarlo.
        </span>
      </li>
      <li>
        <span>
          <strong>Los permisos por rol se controlan en el servidor.</strong> Un
          chofer, un despachante o alguien de RRHH ven y hacen lo que su rol
          permite, aunque intenten llamar al sistema por fuera de la pantalla.
        </span>
      </li>
      <li>
        <span>
          <strong>El soporte no entra a tu cuenta.</strong> Para ayudarte vemos
          una ficha con el estado, la configuración (sí o no) y cantidades, no
          tus viajes ni tus legajos. Cada consulta queda registrada.
        </span>
      </li>
    </ul>

    <h2 id="acceso">2. Quién puede entrar</h2>
    <ul class="tema-items">
      <li>
        <span>
          <strong>Verificación en dos pasos</strong> con una app de autenticación
          (Google Authenticator, Microsoft Authenticator, Authy…), disponible
          para cualquier usuario desde «Mi cuenta».
        </span>
      </li>
      <li>
        <span>
          <strong>Bloqueo por intentos.</strong> Después de varios intentos
          fallidos la cuenta se traba por un rato, cada vez más largo, y te
          avisamos por mail.
        </span>
      </li>
      <li>
        <span>
          <strong>Contraseñas largas y no filtradas.</strong> Pedimos al menos
          10 caracteres y rechazamos las que aparecieron en filtraciones de
          otros sitios. Se guardan cifradas de forma irreversible: nadie, ni
          nosotros, puede leerlas.
        </span>
      </li>
      <li>
        <span>
          <strong>Contraseñas temporales.</strong> Cuando un administrador da de
          alta a alguien con una contraseña, esa persona tiene que cambiarla al
          entrar por primera vez.
        </span>
      </li>
      <li>
        <span>
          <strong>Cambiar la contraseña cierra las demás sesiones</strong>, y
          bloquear o dar de baja a un usuario lo saca del sistema en el momento.
        </span>
      </li>
    </ul>

    <h2 id="registros">3. Registros que no se pueden tocar</h2>
    <p>
      En transporte, un checklist o una planilla OEA firmada vale como respaldo
      ante un control o un siniestro. Por eso:
    </p>
    <ul class="tema-items">
      <li>
        <span>
          <strong>Lo firmado no se edita.</strong> Una planilla firmada queda
          cerrada con la firma, la hora y la ubicación.
        </span>
      </li>
      <li>
        <span>
          <strong>Cada planilla firmada lleva un sello</strong> calculado sobre
          su contenido. Si alguien la modificara por fuera del sistema, el sello
          deja de coincidir.
        </span>
      </li>
      <li>
        <span>
          <strong>Lo borrado se puede recuperar.</strong> Un camión, un legajo,
          un documento o un viaje eliminado por error queda en la papelera y se
          recupera con un clic.
        </span>
      </li>
      <li>
        <span>
          <strong>Registro de actividad.</strong> Queda constancia de cada alta,
          modificación y baja, y de cada vez que alguien abre un legajo, una
          certificación o un documento, o exporta datos.
        </span>
      </li>
    </ul>

    <h2 id="infraestructura">4. Dónde se guardan los datos</h2>
    <p>
      CamioNex funciona en Amazon Web Services, en la región de San Pablo. La
      base de datos no tiene acceso público desde internet, está cifrada y
      tiene copias de seguridad diarias que se conservan 35 días. Todo el
      tráfico entre tu navegador o el celular del chofer y el sistema viaja
      cifrado (HTTPS).
    </p>
    <p>
      Los archivos (documentos, fotos, audios, firmas) se guardan en un
      almacenamiento privado: sólo se abren con un link temporal que genera el
      sistema para quien tiene permiso, y que vence en minutos. Cada archivo
      que se sube se revisa por su contenido, no sólo por su nombre. Si un
      archivo se reemplaza o se borra, la versión anterior se conserva 35
      días.
    </p>

    <h2 id="tus-datos">5. Tus datos son tuyos</h2>
    <p>
      Un administrador de la empresa puede descargar en cualquier momento, desde
      «Mis datos», toda la información: una planilla por tabla en Excel y en
      CSV, el PDF de cada liquidación y orden de taller, y los archivos
      originales. No depende del plan y sigue disponible aunque la cuenta esté
      suspendida o dada de baja. Cada descarga queda registrada y les avisamos
      a todos los administradores.
    </p>

    <h2 id="reportar-vulnerabilidad">6. Reportar una vulnerabilidad</h2>
    <p>
      Si encontraste un problema de seguridad, escribinos a
      <a href="mailto:info@northar.com.ar">info@northar.com.ar</a> contando qué
      encontraste y cómo reproducirlo. Te pedimos que no accedas a datos de
      otras empresas ni afectes el servicio mientras lo probás. El contacto
      también está publicado en
      <a href="/.well-known/security.txt">/.well-known/security.txt</a>.
    </p>
    <p>
      Cómo tratamos los datos personales está en la
      <NuxtLink to="/politica-de-privacidad">Política de Privacidad</NuxtLink>
      y en los
      <NuxtLink to="/terminos-y-condiciones">Términos y Condiciones</NuxtLink>.
    </p>

    <h2 id="preguntas">7. Preguntas frecuentes</h2>
    <template v-for="f in FAQ" :key="f.p">
      <h3>{{ f.p }}</h3>
      <p>{{ f.r }}</p>
    </template>
  </LandingPaginaTema>
</template>
