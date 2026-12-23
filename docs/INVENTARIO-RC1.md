# v2.2.0-RC1 — Stock Availability & Reservations

## Actualizar desde v2.1.0 (esquema 10)
Respaldar con el código v2.1.0 y comprobar restauración aislada antes de migrar; conservar .env y volúmenes. Ejecutar desde PowerShell, raíz del repositorio, tras CI aprobado:

~~~powershell
git fetch origin
git switch modernizacion/v2.2.0-inventario-rc1
git pull --ff-only
docker compose -p wesports-pg stop app
docker compose -p wesports-pg up -d --wait postgres
Get-Content -Raw .\db\011-stock-reservations.sql | docker compose -p wesports-pg exec -T postgres psql --no-psqlrc -v ON_ERROR_STOP=1 -U wesports_owner -d wesports
if ($LASTEXITCODE -ne 0) { throw "Migración fallida; no iniciar app" }
docker compose -p wesports-pg up -d --build --wait
docker compose -p wesports-pg exec -T app npm run --silent audit:integrity
~~~

La migración es aditiva y repetible: conserva cantidad, SKU, precios, costos, revisión e historial. No infiere reservas de pedidos previos; comienza en cero. En volúmenes nuevos la migración se aplica en inicialización. Si se viene de esquema anterior, migrar primero a 10.

## Operación
Disponible = cantidad física menos reserva acumulada. Editar inventario permite cambiar el total de reserva (no un delta); exigir motivo si se cambia. Liberar poniendo un total menor; no modifica por sí solo cantidades físicas ni precios. Los cambios quedan registrados en inventory_reservation_events con actor, fecha, antes/después y motivo. Consultar últimos 20 en el modal Editar. Se permite aumentar reservas solo sobre productos activos vinculados y con revisión vigente. Se permite liberar en archivados. Los ajustes no pueden dejar cantidad inferior al total reservado, las transferencias desde saldo de modelo solo usan disponibilidad, y las ventas ordinarias no consumen apartados. Cancelar venta devuelve saldo físico sin alterar reservas. Baja y cambio de código con reservas se bloquean. La base aplica CHECK y trigger de auditoría; no se amplían roles. El resumen y el asistente utilizan disponibilidad para alertas; las métricas de inventario son globales, incluyen stock histórico/archivado y no garantizan que todo el disponible sea vendible. Las reglas de archivo siguen vigentes. Auditoría y plan de conciliación incorporan verificaciones de reservas; no reparar automáticamente.

## Pruebas
Usar producto de prueba y registrar 10 físicas, reservar 7, verificar 3 disponibles. Intentar venta de 4 (debe bloquear), venta de 3 y cancelación (debe restituir a 3 disponibles). Liberar con motivo, verificar 10 disponibles y dos eventos. Intentar edición con revisión desactualizada, reducción física incompatible y baja con reserva. Comprobar filtros y ambas vistas, roles y temas.

## Límites y retorno
Reserva agregada manual, no identifica cliente/pedido ni vencimiento, no existe todavía consumo de reserva como venta. No hacer rollback de código a 2.1.0 con reservas: la versión anterior desconoce la disponibilidad. Si es imprescindible restaurar el estado anterior, hacerlo con respaldo previo de esquema 10 en un proyecto nuevo y revisar las operaciones realizadas desde la migración; no borrar el origen. El esquema 11 no se revierte por SQL automático. Mantener datos y credenciales privados.
