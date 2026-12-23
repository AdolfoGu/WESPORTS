# Respaldo y recuperación · WESPORTS 2.4.0

## Procedimiento vigente: esquema 21

Los scripts de esta edición respaldan datos comerciales y fotografías; comprueban conteos, huellas de registros, archivos y sumas SHA-256. Incluyen las tablas de POS, promociones, caja, devoluciones, clientes y crédito. No incluyen sesiones ni contadores de solicitudes. No son respaldos automáticos ni cifrados.

Antes de empezar, conserva el código y la configuración de la instalación, verifica espacio disponible, construye la imagen correspondiente y detén **todos** los escritores. Ejecuta desde la raíz con Bash, Docker Compose, coreutils y Python 3 disponible como python3. En Windows usa Git Bash.

```bash
mkdir -p backups
docker compose -p wesports-pg stop app
bash scripts/backup.sh wesports-pg backups/copia-001
```

Usa un directorio nuevo para cada copia. Si termina correctamente, comprueba los checksums y ensaya la restauración sin alterar el origen:

```bash
(cd backups/copia-001 && sha256sum -c SHA256SUMS)
bash scripts/restore-isolated.sh wesports-restore-prueba backups/copia-001
```

El proyecto de restauración debe ser nuevo y comenzar con wesports-restore-. El script de 2.4.0 sólo acepta respaldos de esquema 21; levanta PostgreSQL aislado, verifica el manifiesto y ejecuta una auditoría comercial. No inicia el servidor HTTP del destino. Si falla, conserva los datos y no uses una copia incompleta. Cuando se haya verificado el respaldo, se puede reanudar la aplicación de origen:

```bash
docker compose -p wesports-pg up -d --wait app
```

Guarda los respaldos en almacenamiento privado y cifrado, con acceso limitado y retención definida. Incluyen datos personales, hashes de contraseñas e imágenes. Conserva los secretos de infraestructura por separado. No publiques copias, no restaures datos de procedencia desconocida y nunca elimines volúmenes de trabajo. Los checksums detectan corrupción accidental, no garantizan autenticidad. Para versiones de esquema anteriores, utiliza primero su código compatible, verifica una restauración aislada y después ensaya las migraciones pertinentes.

## Referencia histórica de versiones anteriores

Los siguientes procedimientos se conservan como referencia y **no sustituyen las instrucciones vigentes de esquema 21**.


## Antes de respaldar
Utilizar Bash, Docker Compose, coreutils y Python 3. Ejecutar desde la raíz. Construir la imagen correspondiente al esquema del respaldo previamente, verificar espacio disponible y detener todos los escritores (app, tareas de importación, otros servicios y accesos administrativos). El procedimiento no es un snapshot distribuido para sistemas activos. El verificador comprueba conteos, correspondencia de imágenes, tamaños y hash SHA-256; no sustituye conciliación fila por fila. El dump completo de datos comerciales y el tar tienen checksums. No incluir credenciales de infraestructura en el respaldo.

~~~sh
mkdir -p backups
docker compose -p wesports-pg stop app
bash scripts/backup.sh wesports-pg backups/copia-001
docker compose -p wesports-pg up -d app
~~~

El directorio debe ser nuevo. Si falla, no restaurar archivos parciales. Los archivos contienen datos personales, hashes de contraseña e imágenes; mantener cifrados en almacenamiento privado, con acceso limitado y retención definida. No incluirlos en Git. Las sesiones y contadores se excluyen deliberadamente; los usuarios deberán iniciar sesión después de recuperación. Conservar configuración y secretos por un canal separado. Los checksums detectan corrupción accidental, no autenticidad.

## Restaurar sin destruir origen
Con el mismo código y esquema 10 y secretos de prueba válidos, ejecutar:

~~~sh
bash scripts/restore-isolated.sh wesports-restore-prueba backups/copia-001
~~~

El destino debe ser nuevo y comenzar por wesports-restore-. El script comprueba checksums y rutas de imágenes, inicia sólo PostgreSQL, importa datos con triggers deshabilitados durante la carga para no duplicar movimientos y comprueba conteos e imágenes. No borra datos originales ni inicia el servidor HTTP. Usar exclusivamente respaldos propios confiables: pg_restore ejecuta contenido privilegiado. Si falla, conservar origen y evidencia; usar otro nombre de proyecto después de investigar. No usar down -v sobre un proyecto real. Antes de una recuperación efectiva, reconciliar datos, validar integridad funcional, decidir credenciales, planear ventana de corte y probar el servicio aislado. El CI sólo usa fixtures sintéticos.

## Límites
No hay backup automático, cifrado integrado, PITR ni restauración directa de respaldos de esquema anterior a 10. Para un respaldo de esquema 4, restaurar con v2.0.1 y luego migrar. Revisar política de copias 3-2-1 y objetivos RPO/RTO con el operador. La prueba de laboratorio no certifica recuperación de producción.

Para respaldos de esquema 5 usar primero la versión RC1.1 en un proyecto aislado y migrar a esquema 6 posteriormente.

Para restaurar respaldos del esquema 6 usar RC2 en proyecto aislado y después aplicar 007. Los respaldos de esquema 7 incluyen product_variants.

Para restaurar respaldo de esquema 7, usar primero RC3 en proyecto aislado y luego aplicar 008.

Para restaurar esquema 8 usar RC3.1.1 en proyecto aislado y luego migrar a 9. El manifiesto incluye todas las imágenes de galería.

Para respaldos de esquema 9 utilizar RC4.1 en proyecto aislado y después migrar a 10.

## Esquema 11 (v2.2.0-RC1)
Usar la versión que corresponda al esquema del respaldo: RC1 incluye inventory_reservation_events y la columna reserved_qty. Restaurar copias de esquema 10 con v2.1.0 en proyecto aislado y después migrar a 11; no mezclar manifiestos. Para proteger la capacidad de venta, no volver al código 2.1.0 mientras existan reservas. El verificador comprueba conteos de tablas e imágenes; no equivale a validación fila por fila. Consultar INVENTARIO-RC1.md.

## Esquema 12 (RC4.1)
Los respaldos incluyen order_stock_reservations y order_reservation_events. Restaurar respaldos de esquema 11 usando primero RC3 en un proyecto aislado, verificar y después aplicar 012. No restaurar un manifiesto 11 directamente sobre 12 ni volver al código RC3 sobre una base 12. Ver [guía RC4.1](INVENTARIO-RC4.md).

## Esquema 13 (RC6)
Respaldo y restauración incorporan asignaciones por partida, historial de asignaciones y estados. El manifiesto verifica también huellas deterministas del contenido de pedidos, partidas, apartados y eventos nuevos. Para restaurar un respaldo de esquema 12, usar RC5 en un proyecto aislado y verificarlo allí antes de migrar. Nunca restaurar directamente un manifiesto 12 sobre 13 ni regresar RC5 sobre una base 13. No borrar volúmenes. La actualización requiere respaldo RC5 verificado, CI aprobado y aceptación local conforme a [PEDIDOS-RC6.md](PEDIDOS-RC6.md).

## Compatibilidad v2.2.0
Esquema 14. El manifiesto incluye la versión de esquema. Restaurar respaldos de esquema 13 con su código original antes de migrar; no mezclar versiones. Consultar INVENTARIO-PEDIDOS-STABLE.md. La auditoría posterior es obligatoria y no inicia la app del destino.

## Esquema 15 — POS RC3.1
El manifiesto añade conteos y huellas de pos_receipts y pos_receipt_lines. Respaldos de esquema 14 se restauran con RC2 antes de aplicar 015. Verificar respaldo y restauración aislada antes de migrar. No mezclar versiones ni eliminar volúmenes.

## Esquema 16 — POS RC4.1
El manifiesto incluye descuentos, precios originales y huella de sales. Restaurar esquema 15 con RC3.1; no mezclar manifiestos. Verificar restauración antes de migrar.
