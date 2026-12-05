# Plan de respuesta a incidentes de seguridad: CamioNex

Qué hacer si se sospecha que alguien accedió a datos que no debía, se filtró
una clave o el sistema está siendo atacado. Está pensado para leerse con apuro:
primero se contiene, después se investiga y después se avisa.

Adaptado de los planes de Aturna (`front-medicina/docs/PLAN-INCIDENTES.md`) y
DataHilo. La infraestructura es compartida: el EC2 (con Aturna y Supernatu) y
la RDS `database-turnos`. El bucket de CamioNex es propio (`wr-camionex-files`).
Un incidente en el servidor o en la base puede alcanzar a los otros productos,
así que hay que revisarlos a todos.

## Quién decide

- **Responsable:** Walter (Northar). Decide si es un incidente, qué se corta y
  a quién se avisa.
- **Contacto externo:** `info@northar.com.ar`, el que publican `/seguridad` y
  `/.well-known/security.txt`. Todo reporte que llegue ahí se responde en el
  día, aunque sea para decir que se está mirando.

## 1. Contener (primeros minutos)

Según lo que pasó, en este orden:

| Situación | Acción |
|---|---|
| Se sospecha que alguien usa sesiones ajenas o hay un fallo de autenticación | Rotar `JWT_SECRET` (en el `.env.production` del servidor y `pm2 reload camionex-back --update-env`). Cierra **todas** las sesiones, también las de la app del chofer, y anula los links para recuperar la contraseña |
| Una cuenta concreta está comprometida | Bloquear al usuario desde Equipo o RRHH (corta su sesión al instante: sube su versión de sesión) o restablecerle la contraseña. Para una empresa entera: superadmin → Empresas → Cambiar estado |
| Se filtró la clave de S3 (`AWS_ACCESS_KEY_ID`) | Desactivar la clave en IAM, crear otra, actualizar el secret y deployar. Revisar en CloudTrail (`northar-trail`) qué se hizo con la clave vieja. Es la del usuario IAM `s3-camionex`, que sólo puede leer y escribir en `wr-camionex-files` |
| Se filtró la contraseña de la base (`DB_PASSWORD`) | Cambiarla en RDS, actualizar el secret y deployar. La base no es pública, así que además hay que revisar quién tuvo acceso al EC2. La RDS es compartida: avisar en los otros productos |
| Se filtró `MP_ACCESS_TOKEN`, `MP_CLIENT_SECRET` o `MP_WEBHOOK_SECRET` | Regenerarlos en Mercado Pago, actualizar los secrets y deployar. Revisar en Mercado Pago los cobros y las suscripciones de esos días y la tabla `mp_webhook_events` |
| Se filtró `ENCRYPTION_KEY` | Los secretos de la verificación en dos pasos quedan expuestos (también hace falta la base para usarlos). Poner una clave nueva y pedir a quienes la tienen activa que la vuelvan a configurar: con la clave nueva los secretos viejos no se descifran, así que hay que limpiar las columnas `totp*` de esos usuarios |
| Un usuario perdió el celular y los códigos de recuperación | Verificar su identidad por otro canal y limpiarle `totpSecret`, `totpEnabledAt`, `totpLastStep` y `totpRecoveryCodes` en `user`. Avisarle que la vuelva a activar. Si es un superadmin, el sistema le pide configurarla de nuevo al entrar |
| Se filtró la contraseña SMTP | Cambiarla en el proveedor de correo y en el secret. Revisar si se mandaron correos desde la cuenta |
| Ataque de fuerza bruta o tráfico raro | El rate limit, el bloqueo progresivo por cuenta y el captcha ya actúan. Si hace falta, bloquear la IP en el security group o en nginx |
| Se sospecha que alguien alteró una planilla firmada | `GET /api/v1/checklists/:id/integrity` o `GET /api/v1/oea/:id/integrity`: si `valido` es `false`, el contenido no coincide con el sello. Comparar contra un backup de RDS restaurado aparte |
| Hay que frenar todo | `pm2 stop camionex-back` en el EC2. El front sigue mostrando la landing y las páginas públicas (pre-renderizadas). Es el último recurso. **No tocar** los procesos de Aturna ni de Supernatu |

**No borrar nada** durante la contención: los logs y los datos son la evidencia.

## 2. Investigar

Dónde mirar:

- **`audit_logs`** en la base de producción, con un usuario de sólo lectura.
  También se ve desde superadmin → Auditoría.
  - Registra cada alta, modificación y baja de la API (`http.create`,
    `http.update`, `http.delete`), con usuario, empresa, IP y user agent. Las
    contraseñas y tokens del body se guardan ocultos.
  - Registra las lecturas de legajos, movimientos, certificaciones,
    documentos y choferes (`http.read`), las descargas de archivos y las
    exportaciones (`http.export`), incluida "Mis datos".
  - Registra cada consulta del superadmin a una empresa y a su ficha de
    soporte.
- **Logs de pm2** en el EC2: `pm2 logs camionex-back --lines 2000`. En
  producción sólo quedan errores y advertencias.
- **Logs de nginx** en el EC2 (`/var/log/nginx/`): los pedidos por IP.
- **CloudTrail** (`northar-trail`, todas las regiones): las acciones sobre la cuenta de AWS.
- **GuardDuty**, una vez activado: las alertas de comportamiento raro.
- **Backups:**
  - RDS permite restaurar a cualquier minuto de los últimos 35 días en una
    instancia aparte, para comparar sin tocar producción.
  - El bucket `wr-camionex-files` tiene versionado desde el 2026-12-05: un
    archivo pisado o borrado se recupera desde sus versiones anteriores
    durante 35 días (consola de S3 → "Mostrar versiones").

Anotar en un documento, con la hora: qué se vio, qué se hizo y quién lo hizo.

## 3. Avisar

La Política de Privacidad promete avisar de un incidente que afecte datos
personales.

- **A las empresas afectadas:** por email a sus administradores, en cuanto se
  sepa qué datos fueron alcanzados. Decirles:
  - qué pasó;
  - qué datos se vieron afectados (legajos, documentos, viajes…);
  - qué se hizo;
  - qué tienen que hacer ellas, por ejemplo cambiar la contraseña o activar la
    verificación en dos pasos.
- **A la AAIP** (Agencia de Acceso a la Información Pública): cuando haya
  datos personales comprometidos con riesgo relevante (Ley 25.326). En
  CamioNex hay datos sensibles: los psicofísicos de los choferes son datos de
  salud. Consultar con asesoría legal si corresponde notificar y en qué plazo.
  Ante la duda, notificar.
- **A los choferes y empleados:** lo hace cada empresa, porque es la
  responsable de esos datos. CamioNex le da la información que necesite.
- **A los otros productos de Northar:** si el incidente tocó la infraestructura
  compartida (EC2, RDS), seguir también sus planes.

## 4. Después

- Corregir la causa y sumar un test o un chequeo para que no vuelva a pasar.
- Si el incidente reveló algo que falta en la skill `auditoria-seguridad`,
  agregarlo ahí y llevarlo a los otros productos.
- Revisar este plan: ¿faltó algo? ¿Algún paso no anduvo?
