# RC2 — Categories & Brands

Antes de migrar, respaldar con RC1.1 siguiendo RESPALDO.md del commit anterior. Conservar .env, imágenes y volúmenes. Detener app y otros escritores. Desde PowerShell en la raíz:

~~~powershell
git fetch origin
git switch modernizacion/v2.1.0-productos-rc2
docker compose -p wesports-pg stop app
docker compose -p wesports-pg up -d --wait postgres
Get-Content -Raw .\db\006-classifications.sql | docker compose -p wesports-pg exec -T postgres psql --no-psqlrc -v ON_ERROR_STOP=1 -U wesports_owner -d wesports
if ($LASTEXITCODE -ne 0) { throw "Migración fallida; no iniciar app" }
docker compose -p wesports-pg up -d --build --wait
~~~

Se requiere esquema 5 previo (si vienes de 4, aplica primero 005). No borrar volúmenes. En caso de reversión completa, restaurar el respaldo del esquema 5 en un proyecto aislado; volver sólo al código anterior no elimina las FK y puede impedir escrituras de etiquetas nuevas.

Catálogo > Clasificaciones: alta, cambio de nombre, eliminación de registros sin uso. Los selectores de productos usan nombres existentes; el CSV admite coincidencias sin distinguir mayúsculas, y rechaza el lote si no existen. La migración conserva una grafía determinista de etiquetas equivalentes por lower(btrim); no combina diferencias de acentos o espacios interiores. No modifica existencias ni ventas. Las clasificaciones son globales y se administran con permiso catalog:write.
