# WESPORTS v2.2.0 — Inventory & Order Management
## Alcance
Consolida productos, variantes, inventario por SKU, reservas, movimientos, valoración, planificación, pedidos y ventas ordinarias. Pedidos conserva los estados Borrador, Pendiente, En preparación, Listo para entregar y Cancelado. Las reservas sin asignar requieren evidencia del SKU/talla o liberación explícita. No existe todavía finalización a venta ni caja POS. No consume unidades comprometidas al registrar ventas ordinarias.
## Instalación nueva
Con Docker Desktop (contenedores Linux) y Compose v2, clonar el repositorio y seleccionar la versión validada. Copiar .env.example a .env local y configurar tres secretos independientes. Ver README. Mantener ALLOW_SIGNUP=false excepto durante el alta controlada del primer usuario.
~~~powershell
docker compose -p wesports-pg up -d --build --wait
~~~
Abrir http://localhost:3000. Un volumen vacío inicializa las migraciones hasta 014. No publicar la base de datos ni reutilizar volúmenes MongoDB.
## Actualización desde esquema 13
Antes de actualizar el código, en la versión de origen (esquema 13), crea y verifica un respaldo con Git Bash:
~~~bash
mkdir -p backups
docker compose -p wesports-pg stop app
bash scripts/backup.sh wesports-pg backups/pre-esquema14 && bash scripts/restore-isolated.sh wesports-restore-pre-esquema14 backups/pre-esquema14
~~~
Usar nombres nuevos. Si falla, detener la actualización; conservar el origen. La aplicación del destino no se inicia. El respaldo contiene información confidencial. Conservar el mismo .env y volúmenes. Si el código ya fue actualizado sin migrar, usar el commit original en un checkout limpio (9a1f7dc para el candidato inmediatamente anterior), sin iniciar una versión antigua sobre una base ya migrada.

Con el respaldo verificado, actualizar el código en la rama de entrega. Ejecutar ambas puertas locales antes de migrar la instalación real. Desde PowerShell:
~~~powershell
docker compose -p wesports-pg up -d --wait postgres
docker compose -p wesports-pg exec -T postgres psql -U wesports_owner -d wesports --no-psqlrc -v ON_ERROR_STOP=1 -f /docker-entrypoint-initdb.d/15-order-ready.sql
~~~
Confirmar que la migración termina con COMMIT antes de reconstruir:
~~~powershell
docker compose -p wesports-pg up -d --build --wait
docker compose -p wesports-pg exec -T app npm run --silent audit:integrity
~~~
El esquema 14 amplía los estados sin reescribir datos ni eventos; no ejecutar 013 otra vez ni down -v. Los respaldos de esquema 13 se restauran con su versión original, no directamente con esquema 14. Para regresar, usar el respaldo anterior en un proyecto aislado con el código de origen; no degradar el esquema en el mismo volumen. Desde esquema 12 seguir primero la guía RC6 con su versión y respaldo originales.
Si ya se tiene esquema 14, basta validar y reconstruir; no repetir la migración.
## Ciclo operativo
Borrador → Pendiente → En preparación → Listo para entregar. Para editar desde Listo, regresar a En preparación y después a Pendiente. Listo requiere 100% de cobertura y ninguna reserva sin asignar; no registra ventas ni consume existencias físicas. Cancelar desde Listo vuelve a preparación y pendiente dentro de una sola transacción y libera únicamente las reservas del pedido, conservando eventos. Finalizado se incorporará con POS.

## Puerta de liberación
- En PowerShell: powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\validar-local.ps1
- En Git Bash: bash scripts/validar-integracion-local.sh
- En la instalación de trabajo: auditoría sin críticos, versión 2.2.0 visible, datos preservados, flujo de pedidos y stock operativo.
- Advertencias históricas: revisar plan:reconcile sin aplicar cambios automáticamente.
La etiqueta v2.2.0 se publica después de la aceptación. No se declara certificación de producción, ni se afirma GitHub Actions aprobado sin evidencia.
## Siguiente hito
v2.3.0 POS: terminal y carrito, lectura de códigos, pagos, descuentos, caja, comprobantes, devoluciones, crédito/clientes y reportes/permisos. La conversión de reservas de pedido a venta requerirá un diseño transaccional separado y una nueva migración si corresponde; no forma parte de esta liberación.

## Reserva desde la partida
El campo Cantidad total a reservar indica el saldo objetivo. Si aún no hay unidades asignadas y hay stock disponible, sugiere el máximo posible sin reservar automáticamente. Guardar aplica la cantidad indicada; escribir cero libera. El aviso distingue actualización, liberación y ausencia de cambios. Verificar avance y estado después de guardar; En preparación requiere cobertura completa y ninguna reserva sin asignar.
