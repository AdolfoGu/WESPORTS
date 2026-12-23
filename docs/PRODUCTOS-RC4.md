# RC4 — Galería de productos

Respaldar con RC3.1.1 y mantener .env y volúmenes. Detener escritores. En PowerShell:

~~~powershell
git fetch origin
git switch modernizacion/v2.1.0-productos-rc4
docker compose -p wesports-pg stop app
docker compose -p wesports-pg up -d --wait postgres
Get-Content -Raw .\db\009-product-gallery.sql | docker compose -p wesports-pg exec -T postgres psql --no-psqlrc -v ON_ERROR_STOP=1 -U wesports_owner -d wesports
if ($LASTEXITCODE -ne 0) { throw "Migración fallida; no iniciar app" }
docker compose -p wesports-pg up -d --build --wait
~~~

Requiere esquema 8. No mueve ni cambia imágenes existentes. Desde Catálogo > Imágenes agregar hasta cinco archivos adicionales, individualmente, JPEG/PNG de hasta 5 MiB. La portada se intercambia con la foto elegida, y la anterior permanece en galería. El detalle permite navegar con miniaturas. Eliminar una imagen adicional requiere confirmación; no se permite eliminar la única imagen principal. Para eliminar un modelo sin otras referencias, retirar primero las imágenes adicionales. Se conservan permisos, CSRF y límites de carga. El CSV y el alta inicial conservan una única imagen; carga múltiple inicial y zoom están pendientes. La verificación offline incluye archivos adicionales y detecta discrepancias, por ejemplo tras una interrupción del proceso entre escritura de archivo y commit o entre commit y retirada. No usar código anterior para escribir sobre esquema 9; restaurar copia esquema 8 en proyecto aislado para reversión completa.

## RC4.1 — Ajustes UX/UI
Si ya migraste a esquema 9, basta git pull en la rama RC4 y reconstruir Compose. Notificaciones flash y errores en formularios modales usan diálogo global con Aceptar, cierre y Escape; errores mantienen el formulario y datos. Los avisos HTML originales sirven de respaldo sin JavaScript. Las tarjetas del catálogo e inventario ordenan acciones en cuadrícula con iconos. Editar inventario abre modal desde Inventario; si cambia la revisión de stock, cerrar y reabrir antes de reintentar. Registrar venta y enlaces directos de otros módulos siguen como pantallas independientes. Sin cambios al esquema o permisos.
