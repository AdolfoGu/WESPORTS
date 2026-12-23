# RC3.1 — Inventario y ventas por variante

Respaldar con RC3 Hotfix 2, conservar .env y volúmenes. Detener escritores. Desde PowerShell:

~~~powershell
git fetch origin
git switch modernizacion/v2.1.0-productos-rc3.1
docker compose -p wesports-pg stop app
docker compose -p wesports-pg up -d --wait postgres
Get-Content -Raw .\db\008-variant-inventory.sql | docker compose -p wesports-pg exec -T postgres psql --no-psqlrc -v ON_ERROR_STOP=1 -U wesports_owner -d wesports
if ($LASTEXITCODE -ne 0) { throw "Migración fallida; no iniciar app" }
docker compose -p wesports-pg up -d --build --wait
~~~

Requiere esquema 7. 008 conserva inventario anterior con variant_id NULL y ventas históricas sin cambios. En Agregar inventario seleccionar modelo y SKU opcional. Si hay saldo histórico positivo, seleccionar Transferir e indicar la cantidad real de esa variante; el origen se reduce y se crea el registro de destino en una sola transacción. El costo se hereda para conservar la valoración; el precio se hereda si se deja vacío. Para unidades realmente nuevas con saldo histórico, crear variante con cero y registrar ajuste por recepción, no contar las mismas unidades dos veces. Cada SKU tiene un registro, y su código no puede coincidir exactamente con otro código de inventario. SKU, talla, color y código de barras quedan bloqueados mientras haya inventario asociado. Las ventas conservan SKU, modelo, talla, color, precio y costo registrados; cancelación restituye al mismo registro. Reportes/indicadores operan por código de inventario, por tanto los SKU aparecen como registros separados. El stock sin asignar sigue vendible como antes; cancelaciones anteriores regresan a su registro original. En esta versión la transferencia está disponible al crear inventario de variante; transferir a un SKU que ya existe, carga masiva de variantes, agrupación de reportes por modelo y pedidos por SKU son pendientes. No usar el código RC3 anterior para escribir después de migrar; restaurar respaldo previo en proyecto aislado si se necesita revertir completamente.

## RC3.1.1 — Modales de inventario
Con esquema 8 basta git pull en la rama RC3.1 y reconstruir Compose. Los botones Movimientos y Agregar inventario abren diálogos; el historial conserva los últimos 100 registros, con desplazamiento en móvil. Cerrar o Regresar vuelve al mismo inventario sin navegar; al guardar correctamente se recarga la misma URL. Un error mantiene el formulario abierto. Edición y registro de ventas conservan sus pantallas actuales. No cambia el esquema ni la lógica de transferencias.
