# Pruebas de restauración: CamioNex

Registro de las pruebas de restauración de los backups (base y archivos).
Auditoría, punto H4. Frecuencia: **trimestral**. Próxima prueba: **marzo 2027**.

## Configuración vigente (verificada el 2026-12-05)

| Recurso | Configuración |
|---|---|
| RDS `database-turnos` (MySQL 8.4, db.t4g.micro, sa-east-1). Es **compartida** con Aturna y DataHilo | Backups automáticos diarios, retención de **35 días**, restauración a cualquier minuto (point-in-time), cifrada (KMS), sin acceso público, protección contra borrado. Ventana de backup 03:35–04:05 UTC (00:35–01:05 ART). El 2026-12-05 a las 19:59 UTC el último punto restaurable era de 3 minutos antes |
| S3 `wr-camionex-files` | **Versionado** activo desde el 2026-12-05, cifrado SSE-S3 (AES256), Block Public Access completo y sin política pública. Lifecycle `versiones-viejas-35-dias`: las versiones viejas se borran a los 35 días y las subidas multiparte incompletas a los 7 |

## Procedimiento

### Base (point-in-time)

La instancia es la misma que usan Aturna y DataHilo: una prueba restaura los
datos de todos. Conviene hacerla una sola vez por trimestre para los tres
productos y anotarla en cada uno.

1. RDS → `database-turnos` → *Actions* → *Restore to point in time*, o la API
   `RestoreDBInstanceToPointInTime`.
   - Identificador `database-turnos-restore-test`, clase `db.t4g.micro`, sin
     acceso público, Single-AZ.
   - El mismo subnet group y security group que la original.
   - Retención de backup 0 y sin protección contra borrado.
2. Esperar el estado `available` y anotar cuánto tardó.
3. Desde el EC2 (la instancia no es pública), comparar contra producción los
   conteos de `trucks`, `trips`, `employees`, `documents` y `checklists`, y
   abrir un par de checklists firmados al azar. Con
   `GET /api/v1/checklists/:id/integrity` apuntado a la copia, el sello tiene
   que dar `valido: true`.
4. Borrar la instancia temporal, sin snapshot final.

En un caso real, el dato borrado por un usuario se recupera primero desde la
**papelera** de la app (`/admin/papelera`). La restauración de la base es para
cuando se perdió algo que la papelera no cubre: se restaura aparte y se copian
sólo las filas que hacen falta, sin pisar producción.

### Archivos (versión anterior de un objeto)

1. Subir un objeto de prueba a `restore-test/`, sobrescribirlo y borrarlo.
2. Verificar que ya no se ve (404).
3. Recuperar la versión original con `CopyObject` usando su `VersionId`, o
   desde la consola: *Show versions* → descargar o copiar la versión.
4. Verificar el contenido y borrar el objeto de prueba.

En un caso real (un documento pisado o borrado): buscar la key en la tabla que
corresponda (`documents.fileKey`, `attachments.s3Key`, `certifications.fileKey`,
…), listar las versiones del objeto (`ListObjectVersions`) y borrar el
marcador de borrado o copiar la versión anterior.

---

## 2026-12-05: prueba inicial

**Responsable:** Walter.
**Motivo:** verificación después de activar el versionado del bucket (auditoría H2).

### Archivos (S3)

| | |
|---|---|
| Inicio | 2026-12-05 19:59:34 UTC |
| Fin | 2026-12-05 19:59:38 UTC |
| Duración | unos 4 s |
| Resultado | ✅ El objeto `restore-test/prueba-restauracion.txt` se sobrescribió y se borró (404). Se recuperó la versión original `kJryOrI9G.7ehama_erBjRjRJTje6iKd` con el contenido intacto. Después se borró el objeto de prueba: sus versiones vencen por lifecycle a los 35 días |

### Base (RDS)

No se hizo una restauración nueva: es la misma instancia que Aturna probó el
**2026-11-21** (`front-veterinaria/docs/pruebas-restauracion.md`). La
restauración point-in-time estuvo disponible en unos **7 minutos**, con un
punto de restauración de unos 3 minutos antes.

En esa prueba no se verificó el contenido. **Para la próxima (marzo 2027):**
hacerla para los tres productos juntos y verificar los conteos de CamioNex
desde el EC2, según el paso 3 del procedimiento.
