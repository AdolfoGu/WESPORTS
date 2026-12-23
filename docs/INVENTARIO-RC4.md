# RC4.1 — Reservas vinculadas y actualización de esquema 11 a 12
**No actualizar hasta aprobar CI del commit que se instalará.** Usar primero una copia aislada. Confirmar que el esquema actual contiene versión 11. Si es anterior, aplicar las migraciones faltantes con sus guías.
## Respaldo previo
Con código e imagen RC3 (esquema 11), detener app y todos los escritores, generar respaldo siguiendo RESPALDO.md y comprobar su restauración aislada con RC3. Conservar .env y volúmenes. No ejecutar down -v. Si no puede respaldar y verificar, no continuar.
## Actualización desde PowerShell
Tras comprobar el respaldo, seleccionar la rama RC4.1 aprobada (main solo cuando se haya integrado):
~~~powershell
git pull --ff-only
docker compose -p wesports-pg stop app
docker compose -p wesports-pg up -d --wait postgres
if ($LASTEXITCODE -ne 0) { throw "PostgreSQL no está listo" }
Get-Content -Raw .\db\012-order-reservations.sql | docker compose -p wesports-pg exec -T postgres psql --no-psqlrc -v ON_ERROR_STOP=1 -U wesports_owner -d wesports
if ($LASTEXITCODE -ne 0) { throw "Migración fallida; no iniciar app" }
docker compose -p wesports-pg up -d --build --wait
if ($LASTEXITCODE -ne 0) { throw "Arranque fallido" }
docker compose -p wesports-pg exec -T app npm run --silent audit:integrity
if ($LASTEXITCODE -ne 0) { throw "Auditoría requiere revisión" }
~~~
Los volúmenes nuevos ejecutan automáticamente los scripts iniciales. La migración es aditiva, transaccional y repetible; preserva saldos manuales, ventas y pedidos existentes. No asigna reservas a pedidos anteriores.
## Aceptación
En Pedidos > Ver > Gestionar reservas, buscar un SKU activo con saldo disponible. Apartar unidades y verificar disminución de disponible, no físico. Editar cantidad, impedir sobreventa y ajuste manual por debajo de unidades comprometidas, bloquear eliminación de pedido con reservas. Liberar y verificar historial del pedido/Kardex. Probar otro usuario, roles, ambos temas y móvil. La venta ordinaria no consume reservas vinculadas; liberar explícitamente. El cliente es el campo textual del pedido, no un CRM.
## Recuperación
No volver a ejecutar RC3 sobre esquema 12. Si falla migración, mantener app detenida e investigar; no borrar volúmenes. Para recuperar el estado anterior, restaurar la copia verificada de esquema 11 usando RC3 en proyecto aislado, conciliar cambios posteriores y planear corte. Los respaldos de esquema 12 se restauran con RC4.1.
