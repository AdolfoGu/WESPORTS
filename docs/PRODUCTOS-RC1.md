# Product Management v2.1.0-rc.1

## Alcance
Cada modelo conserva su código, ID, imagen y descripción. Se añaden nombre comercial (150 caracteres), categoría y marca (100 caracteres cada uno), opcionales. La búsqueda local incluye estos campos. Etiquetas libres: no se deduplican ni gestionan como entidades independientes aún. No cambia el inventario ni las reglas de venta. La gestión de variantes, imágenes múltiples, archivado y paginación es posterior.

## Actualizar desde esquema 4 en Windows (PowerShell)
Antes de cambiar de rama, detener escritores y realizar un respaldo privado con el código v2.0.1 siguiendo RESPALDO.md; si hay datos históricos huérfanos, reconciliar antes de usar el verificador. No regenerar .env. No borrar volúmenes.

~~~powershell
git fetch origin
git switch modernizacion/v2.1.0-productos-rc1
docker compose -p wesports-pg stop app
docker compose -p wesports-pg up -d --wait postgres
Get-Content -Raw .\db\005-product-metadata.sql | docker compose -p wesports-pg exec -T postgres psql --no-psqlrc -v ON_ERROR_STOP=1 -U wesports_owner -d wesports
if ($LASTEXITCODE -ne 0) { throw "Migración fallida; no iniciar app" }
docker compose -p wesports-pg up -d --build --wait
~~~

Abrir http://localhost:3000/catalogo. Registrar/editar un modelo con nombre, categoría y marca, buscar por cualquiera de esos campos, abrir detalle y comprobar inventario previo. Se puede volver al código v2.0.1 sin quitar columnas (no verá los metadatos); conservar respaldo anterior si se necesita recuperar esquema 4.

Las copias de seguridad nuevas corresponden al esquema 5. Para recuperar una copia de esquema 4 usar primero v2.0.1 en un proyecto aislado y migrar después.

## RC1.1 — Modales y carga masiva
Si ya aplicaste el esquema 5, basta git pull en la rama RC1 y docker compose -p wesports-pg up -d --build --wait. No hay nueva migración.

Desde Catálogo, Agregar modelo, Editar y Ver detalle abren un diálogo; al guardar se recarga la misma página. Descargar plantilla genera un CSV con encabezados. Abrir en Excel, conservar códigos como texto (ceros iniciales), guardar CSV UTF-8 con coma o punto y coma, y seleccionar imágenes JPEG/PNG cuyos nombres coincidan exactamente con la columna imagen. Ejemplo: `PR-001,Playera,Nombre,Ropa,Marca,playera.png`. Los campos nombre, categoria y marca son opcionales. Máximo 10 productos y 2 MiB por imagen. No actualiza códigos existentes, ni crea existencias. En errores de validación no se registra ninguna fila; los archivos escritos se intentan retirar ante fallo. Un fallo abrupto de proceso requiere conciliación de archivos. Mantiene roles y CSRF; no modifica CSP.
