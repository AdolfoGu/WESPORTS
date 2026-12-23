# RC3 — Variantes de catálogo

Antes de migrar, respaldar con RC2. Conservar .env y volúmenes. Detener todos los escritores. Desde PowerShell:

~~~powershell
git fetch origin
git switch modernizacion/v2.1.0-productos-rc3
docker compose -p wesports-pg stop app
docker compose -p wesports-pg up -d --wait postgres
Get-Content -Raw .\db\007-product-variants.sql | docker compose -p wesports-pg exec -T postgres psql --no-psqlrc -v ON_ERROR_STOP=1 -U wesports_owner -d wesports
if ($LASTEXITCODE -ne 0) { throw "Migración fallida; no iniciar app" }
docker compose -p wesports-pg up -d --build --wait
~~~

Requiere esquema 6. Cada modelo tiene variantes independientes, sin unidades asignadas automáticamente. SKU único entre variantes sin distinguir mayúsculas; combinación talla/color única por modelo; código de barras numérico opcional 8–14 caracteres, único, sin validación de dígito de control ni certificación GS1. Puede haber un SKU sin talla ni color. El código del modelo sigue siendo un identificador distinto. No permite eliminar modelos con variantes; sí permite eliminar variantes, confirmando la acción. Inventario, ventas, pedidos e importación de modelos siguen funcionando como antes. La carga masiva de variantes y el inventario por variante se implementarán por separado.

Para volver a RC2, el código anterior no reconoce las variantes y las FK pueden bloquear eliminaciones; para una reversión completa restaurar respaldo esquema 6 en proyecto aislado.

## Hotfix 1
Al agregar un modelo se pueden incluir hasta 10 variantes opcionales. Dejar la primera fila vacía si no aplica. Si un SKU o combinación entra en conflicto, el modelo y las variantes se revierten juntos; la imagen se intenta retirar. Si ya aplicaste 007, no hay migración adicional: basta git pull en la rama RC3 y reconstruir Compose. Los campos `action` ya no interfieren con los formularios modales.

Hotfix 2: formularios modales con campo operation, validación de SKU/código de barras en servidor y diagnóstico de envío. No requiere migración.
