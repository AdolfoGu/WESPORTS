# RC5 — Estados y archivado
Respaldar con RC4.1, conservar .env y volúmenes y detener escritores. En PowerShell:

~~~powershell
git fetch origin
git switch modernizacion/v2.1.0-productos-rc5
git pull
docker compose -p wesports-pg stop app
docker compose -p wesports-pg up -d --wait postgres
Get-Content -Raw .\db\010-product-lifecycle.sql | docker compose -p wesports-pg exec -T postgres psql --no-psqlrc -v ON_ERROR_STOP=1 -U wesports_owner -d wesports
if ($LASTEXITCODE -ne 0) { throw "Migración fallida; no iniciar app" }
docker compose -p wesports-pg up -d --build --wait
~~~

Requiere esquema 9. Todos los productos existentes comienzan activos. Archivar conserva código, variantes, galería, existencias, pedidos y ventas; no modifica cantidades ni importes. Filtros Activos, Archivados y Todos. Reactivar desde Archivados. Se permite archivar con stock positivo; el inventario sigue visible, y se permiten ajustes de conciliación de registros existentes y cancelaciones de ventas anteriores. No permite registrar nuevas ventas, nuevas existencias, nuevas variantes, cambios de galería ni edición del producto archivado. Los pedidos conservan su asociación textual histórica; se excluyen códigos archivados de las opciones y se rechaza crear o editar detalles con códigos archivados conocidos; los códigos históricos no presentes en catálogo conservan compatibilidad. El borrado físico de un producto activo sin referencias actuales conserva las restricciones de versiones anteriores; se recomienda archivar, no borrar. El archivo no añade un registro de auditoría independiente ni cambia los indicadores de valoración del inventario. Para revertir, restaurar respaldo esquema 9 aislado; el código anterior no aplica las restricciones de archivado.
