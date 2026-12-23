# RC6 — Order Management Reengineering (candidato de aceptación local)
## Objetivo
Una sola pantalla por pedido, sin doble captura de producto/cantidad. Partidas solicitadas y reservas son conceptos diferentes, pero deben vincularse. Sustituir Playeras del pedido y Reservas del pedido como flujos independientes; mantener rutas anteriores con navegación compatible y controles de autorización.
## Modelo y migración implementados
- Conservar orders, order_items, order_stock_reservations, order_reservation_events e inventory_reservation_events. No recrear ni perder IDs, cantidades, propietarios, cliente textual ni historial.
- Partida: referencia exacta de modelo/SKU y variante real cuando aplica; preservar descripción y talla histórica. Reservas nuevas con relación explícita a la partida y registro de inventario. Mantener agregado actual por pedido/inventario como saldo de control; no contabilizar dos veces.
- Inventario físico no se modifica al reservar. Suma reservada por partida <= cantidad solicitada, suma de asignaciones <= reserva por pedido/inventario, total reservado <= físico. No liberar reservas manuales ni de otro pedido.
- Migración aditiva y transaccional; nuevo vínculo inicialmente nullable para históricos. Generar diagnóstico de coincidencia exacta, ambigua, sin partida, sin variante, exceso; no inferir talla por nombre de modelo ni asignar automáticamente si hay partidas múltiples. En primera fase no escribir asignaciones históricas: conciliación explícita con revisión y evento.
- Conservar reserva sin asignar en el pedido hasta conciliación/liberación explícita; mostrarla por separado y no contarla como avance de partida. Bloquear finalización con pendientes de conciliación.
## Flujo
1. Detalle unificado: cliente, folio, responsable, fecha, solicitadas, reservadas conciliadas, pendientes, reservas sin asignar y progreso. Historial plegable.
2. Alta de partida con selector/búsqueda de catálogo y variantes reales; permitir pedido sin existencia para surtir posteriormente. Mostrar disponibilidad física y comprometida.
3. Reservar parcial o total desde partida; edición/reducción/eliminación de partida con reserva exige liberar o ajustar explícitamente dentro de la misma transacción. Sin reservas arbitrarias fuera de partida nueva.
4. Estados calculados de cobertura: sin reserva, parcial, reservado. Estado operativo separado (borrador, pendiente, preparación, cancelado); cancelación con liberación atómica. No marcar completado como venta hasta diseñar conversión transaccional en POS. Evitar estados contradictorios.
## Puertas técnicas
- Aislamiento propietario, orders:write, CSRF, validación de referencias y cantidades, bloqueo pedido -> producto -> inventario según reglas existentes, revisión optimista. Sin confiar en datos de cliente.
- Auditoría de historial y sumas, migración repetible, restauración de esquema 12 en proyecto aislado antes de migrar. Pruebas con stock insuficiente, duplicados, SKU distinto, reservas huérfanas, ediciones concurrentes, cancelación, aislamiento de usuarios y rollback.
- UI responsive temas claro/oscuro, navegación y teclado; mantener funciones de alta/edición/eliminación y accesibilidad. No sacrificar funcionalidad existente.
- RC6 se inicia sobre RC5 aceptada localmente; RC7 integra y audita Inventario/Pedidos; luego v2.2.0 Stable y POS v2.3.0. No fusionar una migración sin CI y validación local.

## Integración RC6.6
La rama RC6 integra las rutas /pedidos/:id/gestion, sus siete escrituras con auth, orders:write y CSRF, y el nuevo esquema 13. Los GET heredados para usuarios con escritura muestran la gestión unificada o redirigen a ella; POST heredados de partidas y reservas rechazan con 409 tras validar propiedad. La lectura para usuarios sin permiso de escritura conserva la pantalla anterior. La edición de cabecera se mantiene; las partidas modernas conservan SKU/talla y sólo permiten edición de cantidad/descripción, o sustitución explícita mediante eliminar/agregar. El borrador no admite apartados, preparación exige cobertura completa y cero históricos sin asignar, cancelar libera exclusivamente las reservas del pedido. El estado Completado no existe hasta POS. Las reservas antiguas sin vínculo permanecen intactas hasta conciliación manual o liberación confirmada.
### Actualización desde RC5 (sólo con CI completo del commit a instalar)
1. Con código RC5 y esquema 12, detener aplicación/escritores y respaldar con scripts/backup.sh; comprobar restauración aislada de RC5 siguiendo RESPALDO.md. No usar down -v.
2. Seleccionar la rama/commit RC6 aprobado. Iniciar únicamente postgres y ejecutar db/013-order-item-allocations.sql como propietario con ON_ERROR_STOP=1. Confirmar versión 13 y arranque de Docker con build y --wait.
3. Ejecutar npm run audit:integrity en el contenedor app; cualquier hallazgo crítico bloquea aceptación. Las advertencias históricas requieren conciliación, no reparación automática.
4. Validar catálogo, saldos, pedidos anteriores, alta, reserva parcial/total, edición, liberación, conciliación, preparación/cancelación, roles, historial y respaldo/restore. No retroceder RC5 sobre esquema 13. Para recuperar esquema 12, restaurar copia verificada en proyecto aislado y conciliar cambios posteriores.
### Comandos — Git Bash para respaldar, PowerShell para migrar
Con RC5 seleccionada y sin cambios locales pendientes, usar Git Bash desde la raíz del repositorio. Se requiere Bash, coreutils, Python 3 y Docker Compose. Detener también cualquier otro escritor; no continuar ante error. Usar rutas de respaldo nuevas y privadas.

~~~bash
mkdir -p backups
docker compose -p wesports-pg stop app
bash scripts/backup.sh wesports-pg backups/pre-rc6
bash scripts/restore-isolated.sh wesports-restore-pre-rc6 backups/pre-rc6
~~~

La copia restaurada queda aislada y no inicia HTTP. No modificarla ni borrar los volúmenes reales. Si el respaldo o restauración falla, no migrar. Con la restauración aprobada, desde PowerShell y la misma raíz:

~~~powershell
git fetch origin
git switch modernizacion/v2.2.0-pedidos-rc6
git pull --ff-only
# Confirmar que HEAD es el commit cuyo CI completo aprobó antes de continuar.
docker compose -p wesports-pg up -d --wait postgres
if ($LASTEXITCODE -ne 0) { throw "PostgreSQL no listo" }
docker compose -p wesports-pg exec -T postgres psql -U wesports_owner -d wesports --no-psqlrc -v ON_ERROR_STOP=1 -f /docker-entrypoint-initdb.d/14-order-item-allocations.sql
if ($LASTEXITCODE -ne 0) { throw "Migración fallida; no iniciar app" }
docker compose -p wesports-pg up -d --build --wait
if ($LASTEXITCODE -ne 0) { throw "Arranque fallido" }
docker compose -p wesports-pg exec -T app npm run --silent audit:integrity
if ($LASTEXITCODE -ne 0) { throw "Auditoría requiere revisión" }
~~~

El archivo SQL está montado por Compose. La migración no asigna apartados históricos ni cambia cantidades; un volumen nuevo ejecuta automáticamente los scripts. Abrir http://localhost:3000. Probar preferentemente en copia aislada o con pedidos de prueba antes de operar datos reales.

### Aceptación
- Arranque, versión y auditoría sin hallazgos críticos.
- Catálogo, ventas, inventario y pedidos anteriores conservados.
- Gestión única, sin enlaces de doble captura; agregar SKU real, incluso sin existencias.
- Reserva parcial/total y liberación conservan físico; no exceder solicitado o disponible.
- Conciliar históricos verificables sin cambiar saldo; liberar no conciliables sólo con confirmación.
- Editar/reducir/eliminar partidas con liberación explícita y conservación de otras reservas.
- Preparación sólo con cobertura completa y sin históricos pendientes; cancelar conserva partidas e historial y libera el saldo propio.
- Ambos temas y escritorio/móvil, aislamiento y roles.
- Respaldo de esquema 13 con restauración aislada verificada.

Si aparece un error, mantener la aplicación detenida cuando exista riesgo de integridad. No volver a RC5 sobre la base migrada. Recuperar desde la copia previa verificada en un proyecto aislado, conciliar cambios posteriores y planear corte. No usar down -v sobre instalaciones reales.

La fusión se condiciona a CI y aceptación local. La certificación de producción y la conversión pedido-venta no forman parte de RC6.

### Terminología RC6.4
La interfaz utiliza Reservas sin asignar, Reservas pendientes de asignación, Vincular reserva a producto y Avance de reserva. La conciliación sigue siendo el nombre técnico de la operación y sus rutas no cambian. Vincular no crea nuevas reservas ni modifica el saldo; el avance sólo incluye unidades asignadas. Para esquema 13 ya instalado no repetir migración.
