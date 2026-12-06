# Auditoría de seguridad — CamioNex

Auditoría del front (`front-camion`) y del back (`back-camion`) contra el
lineamiento de seguridad de Northar (skill `auditoria-seguridad`).

- **Fecha de la auditoría:** 2026-11-29
- **Implementación de las fases 0 a 3:** 2026-12-05 (ver el registro de avances al final)
- **Cómo usar este documento:** cada ítem es una tarea. Se trabaja por fases, en
  orden. Al terminar una tarea, marcar la casilla, anotar la fecha y el commit, y
  actualizar la tabla de estado del final.
- Las rutas `back/…` son de `back-camion/src/…`; las `front/…`, de este repo.
- Lo que necesita SQL manual, variables de entorno o cambios en AWS/GitHub está
  en la sección **Checklist de deploy**, no mezclado con el código.
- Cuando se cierre un punto de la capa **extendida** (K, L, M, N, O), hay que
  llevarlo también a Aturna y al resto de los productos, y mover el punto a la
  Base de la skill.

---

## Resumen

| Gravedad | Hallazgos |
|---|---|
| Crítico | 1 — toma de cualquier cuenta por "olvidé mi contraseña" |
| Alto | 5 — escalada latente a superadmin, login sin límite y saltable, XSS con token en localStorage, sesiones que no se revocan, `change-password` público |
| Medio | 6 — dependencias, inyección de fórmulas, subidas, headers/CORS, FKs sin validar, secretos |
| Cumplimiento | 7 — impersonación, auditoría parcial, sello de integridad, "Mis datos", `/seguridad`, `security.txt`, plan de incidentes |

Lo que está bien resuelto y no hay que tocar: el aislamiento por empresa
(`TenantRepository` + `TenantSubscriber` + crons por empresa + gateways por
sala), el SQL parametrizado con `orderBy` por lista blanca, el webhook de
Mercado Pago (HMAC + idempotencia), Swagger apagado en producción, `trust proxy`,
y el redirect tras el login.

---

## Fase 0 — Urgente (hoy)

### [x] 0.1 Toma de cualquier cuenta por forgot-password · Crítico · L5

**Qué pasa.** `POST /auth/forgot-password` devuelve el token de reset en la
respuesta. Con sólo saber un email —incluido el del superadmin— se llama a
`POST /auth/reset-password` y se cambia la contraseña. El front no usa ese
token, pero el back lo entrega igual. El mail de reset
(`EmailService.sendEmailResetPassword`) existe y nadie lo llama.

Además, `reset-password` acepta cualquier JWT con `sub`: también el link de
verificación de email (24 h). No valida largo mínimo de la contraseña nueva y el
token se puede reusar durante su hora de vida.

**Dónde.** `back/auth/auth.service.ts:339-361`, `back/auth/auth.controller.ts:64-72`.

**Qué hacer.**
- [x] `forgotPassword`: firmar `{ sub, proposito: 'reset-password', pwd: <huella del hash actual> }` con 1 h, mandarlo con `sendEmailResetPassword` y **no devolverlo**. Responder siempre lo mismo exista o no el email ("Si el email está registrado, te enviamos un link").
- [x] `resetPassword`: exigir `proposito === 'reset-password'` y que la huella coincida con el hash actual (así el token se invalida solo al usarse = un solo uso).
- [x] DTO para reset con `@MinLength(8)` y `@MaxLength(72)`.
- [x] `@Throttle` 3/min en forgot y reset (ver 1.1).
- [x] Revisar que la pantalla `front/pages/auth/forgot-password.vue` siga mostrando el mensaje de "te enviamos un mail".

**Listo cuando.** La respuesta de forgot-password no trae token; un token de
verificación de email falla en reset; el mismo link no sirve dos veces; test e2e
que lo cubra.

**Deploy.** Después de subirlo, rotar `JWT_SECRET` para invalidar cualquier token
de reset ya emitido (cierra todas las sesiones).


**Hecho 2026-12-05.** `forgotPassword` manda el mail y responde siempre lo mismo; el token lleva `proposito: 'reset-password'` y se firma con `JWT_SECRET` + hash actual (un solo uso). DTO `ResetPasswordDto` con 10–72 y política de contraseñas. El front ya mostraba el mensaje; ahora no confirma si el email existe.
### [x] 0.2 Escalada latente a superadmin · Alto

**Qué pasa.** `CreateOperatorDto`, `CreateInviteDto` y `GrantAccessDto` aceptan
`role: 'superadmin'` (`@IsEnum(Role)`). Hoy lo frena sólo que todos los planes
cargados enumeran roles en `limits.roles` (`back/plans/limits.service.ts:112`:
si la lista está vacía, no restringe). Si el superadmin edita un plan y deja
`roles` vacío, cualquier admin de empresa crea un superadmin y ve todas las
empresas.

**Dónde.** `back/auth/dto/create-operator.dto.ts:18`,
`back/invites/dto/create-invite.dto.ts`, `back/hr/dto/grant-access.dto.ts`.

**Qué hacer.**
- [x] Validar contra una lista de roles de empresa (todos menos `SUPERADMIN`) en los tres DTOs.
- [x] En `assertRolPermitido`, rechazar `SUPERADMIN` siempre, haya o no lista en el plan.
- [x] Test: un admin no puede crear ni invitar un superadmin.


**Hecho 2026-12-05.** `@IsIn(COMPANY_ROLES)` en los tres DTOs y `assertRolPermitido` rechaza `superadmin` siempre. Test: `back/auth/dto/superadmin-role.spec.ts`.
---

## Fase 1 — Autenticación y sesión

### [x] 1.1 Rate limit del login y endpoints de cuenta · Alto · C1, C2, C3

**Qué pasa.**
- El throttler cuenta por el hash del header `Bearer` **sin verificar el JWT**: un anónimo manda un token inventado distinto en cada request y nunca cae en el límite por IP. `back/common/throttler/app-throttler.guard.ts:66-78`.
- Login, forgot-password, reset-password y change-password no tienen `@Throttle` propio; sólo el global de 120/min. El comentario de `back/main.ts:110` habla de "20 cada 10 min" pero el decorador no está.
- Una sola capa de límite (`back/app.module.ts:61`).

**Qué hacer.**
- [x] `getTracker`: verificar el JWT (`jwtService.verify`, barato) y usar `user:<id>`; si no hay token válido, `ip:<ip>`.
- [x] Throttler en capas: ráfaga 5/s, sostenido 80/min, largo 900/15 min (valores de Aturna).
- [x] Login 5/min; forgot, reset, change-password, resend-verification 3/min.


**Hecho 2026-12-05.** `THROTTLE_LAYERS` (short 5/s, medium 80/min, long 900/15 min). `getTracker` verifica la firma del JWT. Login 5/min; forgot, reset, change-password y resend-verification 3/min; alta 5/10 min. `test/rate-limit.e2e-spec.ts` actualizado.
### [x] 1.2 Enumeración de cuentas · Alto · L2

**Qué pasa.** El login responde "Email inválido." o "Contraseña inválida."
según el caso (`back/auth/auth.service.ts:282-286`). Forgot dice "Usuario no
encontrado." y change-password "No existe usuario.".

**Qué hacer.**
- [x] Login: un único mensaje "Email o contraseña incorrectos." (hacer el `bcrypt.compare` igual aunque no exista el usuario, para no filtrar por tiempo).
- [x] Forgot: respuesta única (ya cubierto en 0.1).
- [x] Revisar que el front no dependa de los textos viejos.


**Hecho 2026-12-05.** Mensaje único "Email o contraseña incorrectos." y `bcrypt.compare` contra un hash señuelo si el email no existe. El front no dependía de los textos viejos.
### [x] 1.3 Bloqueo progresivo por cuenta · Alto · L3

- [x] Contador de intentos fallidos por usuario (columna `failedLogins`, `lockedUntil`), bloqueo progresivo (p. ej. 5 fallos → 15 min) y mail al titular.
- **Deploy:** migración nueva.


**Hecho 2026-12-05.** `failedLoginCount`/`loginLockedUntil`: cada 5 fallos seguidos traba 15 min, 30, 60… hasta 24 h, con mail al titular. Los emails inexistentes se cuentan en memoria. El segundo paso de 2FA cuenta como intento.
### [x] 1.4 Revocación de sesiones · Alto · L4, B4

**Qué pasa.** El JWT dura 1 día y nada lo invalida: ni cambiar o resetear la
contraseña, ni bloquear al usuario (`user.blocked` sólo se mira en el login,
`back/auth/auth.service.ts:283`), ni cambiarle el rol.

**Qué hacer.**
- [x] Columna `tokenVersion` en `user`, incluida en el payload. Se incrementa al cambiar/resetear contraseña, bloquear, cambiar rol o dar de baja.
- [x] `AuthGuard` la compara contra la base (con caché corta, como `PlanContextService`) y rechaza si `blocked`.
- **Deploy:** migración nueva.


**Hecho 2026-12-05.** `tokenVersion` (`tv`) en el payload; el `AuthGuard` lo compara contra la base (caché de 10 s que se invalida al cambiarlo) y rechaza `blocked` con 401 `SESSION_REVOKED`. Sube al cambiar o resetear la contraseña, bloquear y dar de baja. El rol y la empresa se leen de la base, no del token. El front cierra la sesión y avisa.
### [x] 1.5 `change-password` sin autenticación · Alto

**Qué pasa.** `POST /auth/change-password` es público y recibe email +
contraseña actual: funciona como un login paralelo que no chequea bloqueo ni
email verificado y no tiene límite propio. `back/auth/auth.controller.ts:53`.

**Qué hacer.**
- [x] Ponerlo detrás de `@Auth()` y tomar el usuario del token, no el email del body.
- [x] Incrementar `tokenVersion` (1.4) y mandar aviso por mail (3.8).
- [x] Ajustar la pantalla del front que lo use.


**Hecho 2026-12-05.** `@Auth()` + `{ passwordCurrent, passwordNew }`; devuelve una sesión nueva para el dispositivo actual (el front la guarda). Pantalla nueva: "Mi cuenta" (`/admin/cuenta`, `/chofer/cuenta`, `/superadmin/cuenta`).
### [x] 1.6 Cambio obligatorio de la contraseña temporal · B3

**Qué pasa.** El admin crea usuarios con contraseña (create-user, alta de acceso
desde RRHH) y nada obliga a cambiarla.

- [x] Columna `mustChangePassword`; guard en el back que sólo deja pasar a change-password y logout; redirección en `front/middleware/auth.global.ts`.
- **Deploy:** migración nueva.


**Hecho 2026-12-05.** `mustChangePassword` en las cuentas que crea un admin (create-user y RRHH). `AccountSetupGuard` responde 403 `PASSWORD_CHANGE_REQUIRED` salvo en lo marcado con `@SetupAllowed`. En el front, en vez de una redirección, un diálogo bloqueante (`AccountFirstPasswordDialog`) en los tres layouts.
### [x] 1.7 Normalización del email · B5

- [x] `@Transform(trim + toLowerCase)` en `LoginDto`, `PasswordDto`, `CreateOperatorDto`, `GrantAccessDto`, forgot y resend.


**Hecho 2026-12-05.** Decorador `@normalizeEmail()` (trim + minúsculas) en login, forgot, resend, operador, RRHH, invitación, chofer y alta de empresa.
### [x] 1.8 Política de contraseñas · L1

- [x] Mínimo 10 en todos los DTOs que fijan contraseña (hoy 6 en create-user y login, 8 en alta e invitación, ninguno en reset).
- [x] Opcional: chequeo contra HIBP (k-anonymity) en alta, reset y cambio.


**Hecho 2026-12-05.** 10–72 en todos los DTOs, chequeo HIBP por k-anonymity (`PASSWORD_PWNED_CHECK=false` lo apaga en tests) y rechazo de la que contiene el email. Front: `isPassword` con la misma regla en todos los formularios.
### [x] 1.9 Captcha · B6

- [x] reCAPTCHA v3 (o Turnstile) en login, alta de empresa y forgot-password.
- **Deploy:** por ahora **apagado**, como en Aturna y DataHilo. Para activarlo más adelante: `RECAPTCHA_SECRET_KEY` en el back y `NUXT_PUBLIC_RECAPTCHA_SITE_KEY` en el front, las dos juntas.


**Hecho 2026-12-05.** `@Captcha(action)` (reCAPTCHA v3, header `x-captcha-token`) en login, alta de empresa y forgot-password; sólo actúa si `RECAPTCHA_SECRET_KEY` está configurada. Front: `composables/useCaptcha.ts`, sin site key no carga nada.
---

## Fase 2 — Superficie

### [x] 2.1 XSS almacenado con el token en localStorage · Alto · K2, K3

**Qué pasa.** RRHH carga el nombre del empleado. Ese nombre viaja en el error de
`back/trips/trips.service.ts:464` ("X está de licencia…") y el front lo pinta
con `v-html` en `front/components/trip/TripFormDialog.vue:361` (a través de
`front/components/modal/Confirm.vue:6`). Un usuario de RRHH puede robar el token
de un admin de su empresa; el token vive en `localStorage`
(`front/composables/usePersist.ts:27`).

**Qué hacer.**
- [x] `Confirm.vue`: cambiar `description` a texto plano (slot o `{{ }}`), o pasar por DOMPurify si hace falta HTML. Revisar los ~14 usos.
- [x] `TripFormDialog.vue`, `pages/admin/viajes.vue`, `pages/admin/rrhh/[id].vue`: interpolar como texto.
- [x] Buscar otros `v-html` antes de cerrar (`grep -rn "v-html"`).
- [ ] Mientras el token siga en `localStorage`, la CSP (2.2) pasa a ser obligatoria. **Pendiente de deploy:** la CSP sale en Report-Only; revisar la consola unos días y pasarla a obligatoria con `NUXT_CSP_ENFORCE=true`.


**Hecho 2026-12-05.** `Confirm.vue` recibe texto (string o array de párrafos) y lo pinta con `{{ }}`; los 14 usos convertidos. No quedan `v-html` en el front.
### [x] 2.2 Headers de seguridad · K1, D2

- [x] Back: `helmet()` en `main.ts` y `app.disable('x-powered-by')`.
- [x] Front: headers en `routeRules` o `nuxt-security`: HSTS con `includeSubDomains`, `nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy` (dejar geolocalización, cámara y micrófono, que usa la app del chofer) y CSP en `Report-Only` para empezar.
- Antes: confirmar qué agrega ya nginx (ver la sección AWS).


**Hecho 2026-12-05.** Back: `securityHeaders` (helmet) y `x-powered-by` apagado. Front: `config/security-headers.ts` en `routeRules['/**']` (sólo producción): HSTS, nosniff, `X-Frame-Options: SAMEORIGIN` (no DENY: el manual se abre en un iframe propio), Referrer-Policy, Permissions-Policy con cámara, micrófono y ubicación, y CSP en Report-Only.
### [x] 2.3 CORS de los WebSockets · D1

**Qué pasa.** Los tres gateways usan `cors: { origin: '*' }`
(`back/alerts/alerts.gateway.ts:12`, `incidents.gateway.ts`,
`messages.gateway.ts`). El token también se acepta por query string
(`back/common/tenant/tenant.gateway.ts:58`) y termina en los logs de nginx.

- [x] Extraer `origenesPermitidos()` de `main.ts` a un util y usarlo en los gateways.
- [x] Aceptar el token sólo por `handshake.auth`.


**Hecho 2026-12-05.** `origenes-permitidos.ts` compartido por CORS y los tres gateways (`CORS_SOCKETS`); el token sólo por `handshake.auth` y validado con `verifySessionToken`. El front ya lo mandaba por `auth`.
### [x] 2.4 Límite de payload y logger · D3, D5

- [x] `app.useBodyParser('json', { limit: '50kb' })` y más sólo donde haga falta (firmas de checklist y OEA).
- [x] `NestFactory.create(AppModule, { logger: prod ? ['error','warn'] : undefined })`.
- [x] Revisar los logs con emails (p. ej. "Invitación creada para…").


**Hecho 2026-12-05.** JSON 50 kb (1 mb sólo en checklists, plantillas, OEA y bitácora), logger `['error','warn']` en producción. Los logs de invitaciones ya no llevan el email.
### [x] 2.5 Subidas de archivos · D6, M5

**Qué pasa.** Documentos, certificaciones, movimientos de RRHH y avatar no tienen
lista blanca de tipos. La extensión y el `Content-Type` se toman del cliente
(`back/common/storage/storage.service.ts:48-57`). El logo acepta SVG
(`back/companies/companies.controller.ts:106`). Las subidas aceptan hasta 50 MB.

- [x] Un validador común: lista blanca (jpg, png, webp, pdf; audio y video sólo en incidentes), magic bytes con `file-type`, y extensión derivada del tipo detectado, no del nombre.
- [x] Sacar SVG del logo.
- [x] Error claro si no llega archivo.


**Hecho 2026-12-05.** `file-signature.util.ts`: detección por magic bytes y tres categorías (imagen, documento, evidencia con audio y video). La extensión y el Content-Type salen del tipo detectado. Logo sin SVG. 400 claro si no llega archivo. Se hizo sin `file-type` (ESM-only).
### [x] 2.6 URLs firmadas a 60 s · D7

- [x] Bajar de 300 a 60 s en `attachments`, `documents`, `certifications` y `employment-movements` (o confirmar que el front pide la URL justo antes de abrir).


**Hecho 2026-12-05.** 60 s en documentos, certificaciones y movimientos. Los adjuntos quedan en 300 s a propósito: un video o un audio se reproduce con la URL firmada y con 60 s se corta a mitad de la reproducción.
### [x] 2.7 Inyección de fórmulas en Excel · M2

- [x] En `back/common/excel/excel.util.ts:61`, antes de `json_to_sheet`, prefijar con `'` las celdas de texto que empiecen con `=`, `+`, `-`, `@`, tab o CR.
- [x] Revisar las exportaciones del front (`composables/useExcel.ts`) con el mismo criterio.


**Hecho 2026-12-05.** `neutralizeFormula`/`safeJsonToSheet` en todas las exportaciones del back (test en `excel-formula.spec.ts`). `useExcel` del front sólo descarga lo que arma el back: no hace falta cambiarlo.
### [x] 2.8 FKs del body sin validar y `exists()` · A1, A2

- [x] Validar contra la empresa: `fleetId` (`back/fleet/trucks.service.ts:26`), `ownerId` (`back/documents/documents.service.ts:128`, según `ownerType`), `userId` (`back/hr/employees.service.ts:66`).
- [x] `TenantRepository`: sobreescribir `exists`, `existsBy`, `sum`, `average`, `minimum`, `maximum`, `increment` y `decrement` con el mismo `scopeWhere`. Test en `tenant.repository.spec.ts`.


**Hecho 2026-12-05.** `assertOwned` para `fleetId` (camiones) y `ownerId` (documentos, según el tipo); `userId` en legajos validado contra la empresa. `TenantRepository` cubre `exists`, `existsBy`, `sum`, `average`, `minimum`, `maximum`, `increment` y `decrement`, con tests.
### [x] 2.9 Secretos en el código · H5, N3

- [x] Borrar `back/common/utils/crypto.util.ts` (clave AES hardcodeada, no se usa).
- [x] S3: pasar a rol IAM de instancia y quitar `accessKeyId`/`secretAccessKey` (ver deploy). **Revisado 2026-12-05:** ya usa un usuario dedicado (`s3-camionex`) con permisos mínimos sobre el bucket. Pasar a rol de instancia queda como mejora opcional (el EC2 es compartido).


**Código hecho 2026-12-05:** `crypto.util.ts` reemplazado por AES-256-GCM con `ENCRYPTION_KEY` del entorno (lo usa la 2FA). Falta el rol IAM (AWS).
### [x] 2.10 Dependencias · N1

Estado al auditar (`npm audit --omit=dev`):
- Back: 2 críticas (handlebars, proxy-addr), 27 altas (multer, nodemailer, sharp, socket.io-parser, body-parser, axios, path-to-regexp, xlsx sin fix…).
- Front: 13 altas (vue / @vue/server-renderer XSS, axios, socket.io-parser…).

- [x] `npm audit fix` en los dos repos y subir Nest, multer, nodemailer, sharp, socket.io y vue.
- [x] Evaluar reemplazar `xlsx` (SheetJS de npm, sin parches) por `exceljs`, sobre todo en la importación, que parsea archivos de los usuarios.
- [x] Activar Dependabot en los dos repos.


**Hecho 2026-12-05.** Back: `xlsx` 0.20.3 desde el CDN de SheetJS (la versión con parches; no se pasó a exceljs), Swagger, nodemailer y sharp actualizados, `npm audit fix`. Quedan 35 moderadas (glob/minimatch). Front: vue 3.5.47 y nuxt 3.21, `npm audit fix`; quedan 8 en producción (postcss, vite-builder y minimatch son de build; ws sólo lo usa socket.io-client en Node). Dependabot en los dos repos, contra `dev`.
### [x] 2.11 Webhook de Mercado Pago: replay · E1

- [x] Rechazar avisos con `ts` de más de 5 minutos de antigüedad en `esFirmaMpValida`. (Hoy lo absorbe la idempotencia, por eso es menor.)


**Hecho 2026-12-05.** Ventana de 5 minutos para `ts` (acepta segundos o milisegundos), con test de replay.
---

## Fase 3 — Cumplimiento y comunicación

### [x] 3.1 Reemplazar la impersonación · F4

**Qué pasa.** El superadmin entra como el admin de la empresa
(`back/superadmin/impersonation.service.ts:52`). Está mitigado (sólo lectura,
30 min, se audita el inicio), pero ve todos los datos de los clientes finales y
no se registra cada lectura. El lineamiento dice "no se impersona".

- [x] Ficha de soporte read-only armada con lista blanca de campos (empresa, plan, estado, uso, usuarios con rol y última conexión, credenciales como sí/no), sin legajos ni documentos.
- [x] Auditar cada consulta con el id de la empresa.
- [x] Retirar el endpoint `companies/:id/impersonate` y la barra de soporte del front.


**Hecho 2026-12-05.** Se retiró la impersonación (endpoint, servicio, guard de sólo lectura, barra y flujo del front). Nueva `GET superadmin/companies/:id/support` con lista blanca de campos, auditada como `superadmin.viewed_support_sheet`; botón "Ficha de soporte" en la ficha de la empresa.
### [x] 3.2 Audit log completo · F1

- [x] Interceptor global que registre todas las escrituras (método, ruta, entidad, id, actor) y las lecturas de datos sensibles: legajos y movimientos de RRHH, certificaciones, documentos de choferes, URLs firmadas.
- [x] Ocultar credenciales antes de guardar (password, passwordNew, passwordCurrent, token, recaptchaToken).
- [x] Excluir ruido: webhooks, `change-dark`, notificaciones leídas.


**Hecho 2026-12-05.** `AuditLogInterceptor` global (reglas en `audit-rules.ts`, con tests): todas las escrituras y las lecturas de legajos, movimientos, certificaciones, documentos y choferes, descargas y exportaciones. Body con credenciales ocultas y tope de 4000 caracteres. Se excluyen webhooks, push, notificaciones, preferencias y login.
### [x] 3.3 Sello de integridad · G1, G2, G4

- [x] SHA-256 sobre los campos clave de checklists y planillas OEA firmados, con `hashVersion`, calculado al firmar.
- [x] Endpoint o vista para verificar el sello.
- [x] Pantalla para recuperar registros borrados (hay `deletedAt` pero no restauración).
- **Deploy:** migración (`hash`, `hashVersion`) y script para sellar lo ya firmado.


**Hecho 2026-12-05:** `seal.util.ts` (SHA-256 canónico, `hashVersion`), columnas `contentHash`/`hashVersion` (migración `1788800000000-IntegritySeal`), sellado al firmar y `GET checklists/:id/integrity` y `GET oea/:id/integrity`. Lo ya firmado se sella solo al arrancar la app (`onApplicationBootstrap`, idempotente): prueba que no cambie de ahí en más, no lo anterior.

Papelera: módulo `trash` (`GET trash`, `POST trash/:kind/:id/restore`) con camiones, acoplados, flotas, choferes, legajos, certificaciones, movimientos, documentos, planes de mantenimiento, viajes y combustible. Cada rol ve y recupera lo que puede borrar; lo que depende de un registro borrado pide recuperar primero el padre; los planes de mantenimiento respetan el tope del plan. Tests en `trash.service.spec.ts`. Front: `/admin/papelera`.
### [x] 3.4 "Mis datos" · I1

- [x] Pantalla con exportación completa (Excel + CSV, PDFs de checklists/OEA/rendiciones, archivos originales en un zip), **fuera del gating del plan** y disponible con la cuenta bloqueada (`AccountStatusGuard` ya deja pasar los GET).
- [x] Aviso por mail al admin cuando se hace una exportación completa (L7).


**Hecho 2026-12-05.** Módulo `data-export`: `GET data-export/datos` (Excel + CSV de cada tabla de la empresa, equipo, empresa, PDFs de liquidaciones y órdenes de taller) y `GET data-export/archivos` (originales de S3), en ZIP armado al vuelo. Sólo admin, sin feature, anda con la cuenta bloqueada y también dada de baja (excepción en `AccountStatusGuard`). Mail a todos los admins. Test que fija qué tablas salen. Front: `/admin/mis-datos`.
### [x] 3.5 Página `/seguridad` · J

Ver la sección "Página /seguridad" más abajo.


**Hecho 2026-12-05.** `pages/seguridad.vue`, ver la sección de abajo.
### [x] 3.6 `security.txt` · O4

- [x] `public/.well-known/security.txt` con email de contacto y `Expires`; mencionarlo en `/seguridad`.


**Hecho 2026-12-05.** `public/.well-known/security.txt` (vence 2027-12-01), enlazado desde `/seguridad` y `llms.txt`.
### [x] 3.7 Plan de respuesta a incidentes · O3

- [x] Documento corto: quién decide, cómo se avisa a los clientes y a la AAIP, dónde están los logs (PM2, nginx, `audit_logs`, alerta `TENANT_LEAK`).


**Hecho 2026-12-05.** `docs/PLAN-INCIDENTES.md`.
### [x] 3.8 Avisos por email y 2FA · L6, L7

- [x] Aviso al titular ante cambio de contraseña o email, alta de un admin y exportación completa.
- [x] 2FA TOTP opcional; obligatorio para superadmin.


**Hecho 2026-12-05.** Mails de cambio de contraseña, cambio de 2FA, cuenta trabada, alta de un admin y exportación completa. No hay cambio de email en el sistema, así que ese aviso no aplica. 2FA TOTP para cualquier usuario desde "Mi cuenta"; obligatoria para superadmin cuando `ENCRYPTION_KEY` está configurada (diálogo bloqueante en el front).
---

## Checklist de deploy (fuera del código)

Marcar cuando esté hecho en producción.

- [ ] Rotar `JWT_SECRET` al subir la fase 0 (cierra todas las sesiones y mata cualquier token de reset ya emitido). Hace falta: un token viejo sin `tv` cuenta como versión 0 y seguiría valiendo hasta vencer (1 día).
- [x] Deploy a producción el 2026-12-06 (back 46f7837, front dc0a4b6). Migraciones `1788700000000-SecurityHardening` (seguridad de cuentas y 2FA) y `1788800000000-IntegritySeal` (sello). Corren solas al arrancar (`migrationsRun`). Al arrancar, el back sella las planillas ya firmadas.
- [ ] Variables nuevas del back: `ENCRYPTION_KEY` (texto aleatorio de 32 caracteres o más, p. ej. `openssl rand -base64 48`; sin ella no hay 2FA y no se exige al superadmin), `PASSWORD_PWNED_CHECK` sólo para apagar el chequeo de filtraciones (tests).
- [ ] Front: más adelante, `NUXT_CSP_ENFORCE=true`. `NUXT_BASE_URL_FILES` ya no se usa (se puede borrar de las Variables del repo).
- Captcha: queda apagado por ahora (igual que en Aturna y DataHilo). Para activarlo, `RECAPTCHA_SECRET_KEY` (y opcional `RECAPTCHA_MIN_SCORE`, 0.5 por defecto) en el back y `NUXT_PUBLIC_RECAPTCHA_SITE_KEY` como Variable del repo del front, **las dos juntas**: si el back la tiene y el front no, el login queda rechazado.
- [ ] Dar de alta la 2FA del superadmin al primer ingreso (el sistema la pide).
- [ ] Revisar la consola del navegador en producción unos días por violaciones de la CSP Report-Only y pasarla a obligatoria.
- [ ] Sacar `SEED_ADMIN_PASSWORD` y `SEED_SUPERADMIN_PASSWORD` del `.env.production` si ya no se usan.
- [ ] S3: crear o usar un rol IAM de instancia acotado al bucket de CamioNex y borrar `AWS_ACCESS_KEY_ID`/`AWS_SECRET_ACCESS_KEY` del `.env.production`. Ojo: el EC2 es compartido con Aturna y Supernatu, así que el rol tiene que cubrir los buckets de todos o usar un perfil por app.
- [x] GitHub Actions: `actions/checkout` y `actions/setup-node` fijadas por SHA en los dos repos; gitleaks en `.github/workflows/secretos.yml` (2026-12-05).
- [ ] Reemplazar `ssh-keyscan` por un `known_hosts` guardado en un secret (hace falta crear el secret con la huella del EC2).
- [ ] Activar secret scanning y push protection en los dos repos (GitHub → Settings → Code security).
- [x] Headers: van en el código (helmet en el back, `routeRules` en el front), no en nginx. Si nginx agrega alguno, sacar el repetido.

---

## A confirmar en AWS y otros paneles

| Punto | Qué confirmar | Dónde |
|---|---|---|
| H1 | RDS sin acceso público, cifrada con KMS, backups de 35 días, PITR. **OK 2026-12-05** | `aws rds describe-db-instances --query "DBInstances[].[DBInstanceIdentifier,PubliclyAccessible,StorageEncrypted,KmsKeyId,BackupRetentionPeriod]"` |
| H2 | Bucket privado, cifrado, versionado y con lifecycle de 35 días; revisar en especial `erp_images/` (un comentario dice que es público). **Aplicado 2026-12-05:** ver "Cambios en AWS" | `aws s3api get-public-access-block`, `get-bucket-encryption`, `get-bucket-versioning`, `get-bucket-lifecycle-configuration` con `--bucket <bucket>` |
| H3 | HTTPS en todo, 80 → 443, HSTS | server block de nginx de camionex. **2026-12-05:** redirecciones OK; HSTS sale del código al deployar |
| K1 | Qué headers agrega nginx | `curl -sI https://www.camionex.com.ar` y `curl -sI https://www.camionex.com.ar/api/v1/plans/public`. **2026-12-05:** ninguno (la API todavía manda `X-Powered-By: Express`, se va con el deploy) |
| H4 | Prueba de restauración documentada con fecha. **Hecho 2026-12-05:** `docs/pruebas-restauracion.md` | si no hay, hacerla y documentarla (referencia: `front-veterinaria/docs/pruebas-restauracion.md`) |
| H6 | Usuario MySQL de sólo lectura para soporte, `.cnf` fuera del repo | consola de la base |
| N2 | Secret scanning activado. **2026-12-05:** gitleaks en CI; falta el de GitHub | GitHub → Settings → Code security, en los dos repos |
| N3 | Permisos del usuario o rol dueño de la access key de S3, sin `*`. **OK 2026-12-05** | IAM → Users/Roles → políticas |
| O1 | Registro de las bases ante la AAIP | trámite AAIP |
| O5 | SPF, DKIM y DMARC (`p=quarantine` o más). **Confirmado 2026-12-05** | `nslookup -type=txt camionex.com.ar`, `nslookup -type=txt _dmarc.camionex.com.ar`, selector DKIM del SMTP |

---

## Cambios en AWS (2026-12-05)

Aplicados el 2026-12-05 sobre el bucket `wr-camionex-files`:

- [x] Se borró la política `AllowPublicReadImages` (lectura pública de `images/*`, carpeta vacía y sin uso en el código) y se activó Block Public Access completo.
- [x] Versionado activo y regla de lifecycle `versiones-viejas-35-dias`: borra las versiones viejas a los 35 días, los marcadores de borrado huérfanos y las subidas multiparte incompletas a los 7 días.

Pendiente:

- **GuardDuty: no se activa** (decisión del 2026-12-05, para no sumar costos). Queda CloudTrail (`northar-trail`, multirregión) para investigar.
- [ ] El usuario IAM `backend-s3-user` (clave de 2025-08-13) se sigue usando, pero sobre `wr-test-turnos` (pruebas de Aturna): no es de CamioNex. Revisarlo desde Aturna.

Corregido en el código: el front armaba la URL de la foto de perfil con `NUXT_BASE_URL_FILES`, que apuntaba al bucket de Aturna (`wr-turnos-gestor`), así que no se veía. Ahora el back manda un link firmado de 12 horas en el login y en `GET /auth/session` (`avatar`), y `returnUrlImg` sólo acepta URLs https. `NUXT_BASE_URL_FILES` ya no se usa: se puede borrar de las Variables del repo en GitHub. El logo de la empresa sólo se usa en los PDF, que el back arma leyendo el archivo de S3.

---

## Página `/seguridad`

**Publicada el 2026-12-05** (`pages/seguridad.vue`, en `seo/paginas.ts`, `llms.txt` y las rutas públicas). Sólo afirma lo verificado; el comentario del script dice de dónde sale cada afirmación.

- Afirma: aislamiento por empresa, roles en el servidor, soporte sin acceso a los datos, 2FA, bloqueo por intentos, contraseñas (bcrypt, 10+, filtraciones), cierre de sesiones, lo firmado no se edita, sello, registro de actividad, AWS San Pablo, base sin acceso público, cifrada y con backups de 35 días (RDS compartida, verificada el 2026-11-21 y el 2026-11-29), HTTPS, archivos privados con links temporales y revisados por contenido, "Mis datos", cómo reportar.
- **No afirma** hasta confirmarlo: nada sobre la copia de los archivos (versionado del bucket, H2), la prueba de restauración (H4) ni plazos.
- Requisito: la 2FA se describe como disponible para todos; depende de que `ENCRYPTION_KEY` esté en producción.

---

## Tabla de estado

Leyenda: ✅ cumple · ⚠️ parcial · ❌ falta · ❓ a confirmar · N/A. La columna
**Tarea** apunta a la sección de arriba que lo resuelve.

### Base

| # | Estado | Tarea | Nota |
|---|---|---|---|
| A1 | ✅ | 2.8 | `TenantRepository` + `TenantSubscriber`, también `exists` y agregados |
| A2 | ✅ | 2.8 | `fleetId`, `ownerId`, `userId` validados |
| A3 | ✅ | — | `whitelist: true`; ningún DTO acepta `companyId` |
| A4 | ✅ | 2.3 | socket sólo por `handshake.auth` |
| A5 | ✅ | — | crons por empresa, gateways por sala |
| B1 | ✅ | — | bcrypt 10 |
| B2 | ✅ | 1.4 | JWT 1 d con `tokenVersion` revocable |
| B3 | ✅ | 1.6 |  |
| B4 | ✅ | 1.4 | bloqueo y baja cortan la sesión |
| B5 | ✅ | 1.7 |  |
| B6 | ⚠️ | 1.9 | implementado pero apagado por decisión (igual que Aturna y DataHilo); se activa con las claves |
| B7 | ✅ | — | `@Auth` en todo salvo lo público a propósito |
| C1 | ✅ | 1.1 | tres capas |
| C2 | ✅ | 1.1 | JWT verificado en el tracker |
| C3 | ✅ | 1.1 |  |
| C4 | ✅ | — | |
| D1 | ✅ | 2.3 |  |
| D2 | ✅ | 2.2 | CSP en Report-Only |
| D3 | ✅ | 2.4 |  |
| D4 | ✅ | — | |
| D5 | ✅ | 2.4 |  |
| D6 | ✅ | 2.5 |  |
| D7 | ✅ | 2.6 | 60 s; adjuntos 300 s por la reproducción de video; bucket privado (2026-12-05) |
| E1 | ✅ | 2.11 |  |
| E2 | ✅ | — | |
| F1 | ✅ | 3.2 | interceptor global |
| F2 | ✅ | 3.2 | body con credenciales ocultas |
| F3 | ✅ | — | |
| F4 | ✅ | 3.1 | ficha de soporte, sin impersonación |
| G1 | ✅ | 3.3 |  |
| G2 | ✅ | 3.3 | inmutable y sellado |
| G3 | N/A | — | sin registros migrados |
| G4 | ✅ | 3.3 | papelera (módulo trash) |
| H1 | ✅ | AWS | `database-turnos`: sin acceso público, cifrada, backups de 35 días, protección contra borrado (2026-12-05) |
| H2 | ✅ | AWS | `wr-camionex-files`: Block Public Access completo y sin política pública, cifrado AES256, versionado y lifecycle de 35 días para versiones viejas (aplicado 2026-12-05) |
| H3 | ✅ | AWS | redirecciones 301 a https://www y HSTS en el sitio y la API (producción, 2026-12-06) |
| H4 | ✅ | AWS | `docs/pruebas-restauracion.md`: S3 probado el 2026-12-05; RDS (compartida) probada por Aturna el 2026-11-21, sin verificar contenido. Próxima: marzo 2027 |
| H5 | ✅ | 2.9 | clave hardcodeada eliminada; la de S3 es de un usuario dedicado con permisos mínimos |
| H6 | ❓ | AWS | |
| I1 | ✅ | 3.4 |  |
| J | ✅ | 3.5 |  |

### Extendida

| # | Estado | Tarea | Nota |
|---|---|---|---|
| K1 | ⚠️ | 2.2 | headers en producción desde el 2026-12-06 (HSTS, nosniff, SAMEORIGIN, Referrer y Permissions-Policy; la API sin `X-Powered-By`); falta pasar la CSP de Report-Only a obligatoria |
| K2 | ✅ | 2.1 |  |
| K3 | ⚠️ | 2.1 | sigue en `localStorage` (Capacitor); mitigado por 2.1 y la CSP |
| K4 | ✅ | — | con test |
| L1 | ✅ | 1.8 | con HIBP |
| L2 | ✅ | 1.2 |  |
| L3 | ✅ | 1.3 |  |
| L4 | ✅ | 1.4 |  |
| L5 | ✅ | 0.1 |  |
| L6 | ✅ | 3.8 |  |
| L7 | ✅ | 3.8 |  |
| M1 | ✅ | — | |
| M2 | ✅ | 2.7 |  |
| M3 | ✅ | — | |
| M4 | N/A | — | no descarga URLs del usuario |
| M5 | ✅ | 2.5 |  |
| M6 | ✅ | — | |
| M7 | ✅ | — | escucha en 127.0.0.1 |
| N1 | ⚠️ | 2.10 | 2026-12-05: el front no tiene altas en producción (se sacó `vue3-perfect-scrollbar`, sin uso, y override de `ws`); quedan moderadas de build. Back: 35 moderadas de `glob`/`minimatch` vía typeorm y el mailer (patrones fijos, se arreglan con mayores). Dependabot activo |
| N2 | ⚠️ | deploy | gitleaks en cada push y PR (`.github/workflows/secretos.yml`, sólo commits nuevos); falta activar secret scanning en GitHub |
| N3 | ✅ | 2.9 | usuario `s3-camionex` con `s3:GetObject`/`PutObject` sólo sobre `wr-camionex-files/*`. Sigue siendo una clave estática: el rol IAM es opcional |
| N4 | ✅ | — | actions fijadas por SHA en los dos repos (2026-12-05); Dependabot las actualiza |
| O1 | ⚠️ | AWS | política OK; registro AAIP ❓ |
| O2 | ✅ | — | privacidad §4 (datos de salud, art. 7 Ley 25.326) y términos §10 (el cliente limita la carga al resultado y el vencimiento). Revisado 2026-12-05 |
| O3 | ✅ | 3.7 |  |
| O4 | ✅ | 3.6 |  |
| O5 | ✅ | AWS | camionex.com.ar no manda mail: MX nulo, `spf -all`, DMARC `reject`. El remitente northar.com.ar: SPF de Zoho, DKIM `zmail` y DMARC `quarantine` (2026-12-05) |

---

## Registro de avances

| Fecha | Tarea | Commit | Nota |
|---|---|---|---|
| 2026-12-05 | Fases 0 a 3 (código, back y front) | sin commitear | |
| 2026-12-05 | 3.3 papelera; H3, K1 y O5 verificados desde afuera | back c1922a0, front dba93bb (dev) | |
| 2026-12-05 | H1, H2, N3, CloudTrail y GuardDuty revisados en AWS | front 0a11010 | |
| 2026-12-05 | H2 aplicado (bucket privado, versionado, lifecycle); foto de perfil con link firmado | front e299a91, back 211ec8a | |
| 2026-12-05 | H4 (prueba de restauración de S3), N4 (actions por SHA), gitleaks, dependencias del front | | |
| 2026-12-05 | O2 revisado; política de privacidad con las medidas de seguridad al día; GuardDuty descartado por costo | | |
| 2026-12-06 | Deploy a producción de todo lo anterior. El primer intento del back falló en `npm ci` (htmlnano/cssnano en el lock), corregido en 46f7837 | back 46f7837, front dc0a4b6 | Pendientes: CSP obligatoria, 2FA del superadmin, H6, secret scanning de GitHub, `known_hosts` |
