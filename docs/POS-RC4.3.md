# POS RC4.3 — Promociones por cantidad (incremento 1)
Base: RC4.2, esquema 17. Rama independiente. Motor puro y seis pruebas. No se cambia el paquete, Compose, esquema ni flujo de venta todavía. La instalación mantiene RC4.2.
 
## Reglas propuestas
- NxM repetible por SKU: cada grupo completo de N unidades paga M; sobrantes al precio original. Incluye 2x1 y 3x2.
- Cada enésima unidad con descuento porcentual: por cada grupo completo se descuenta una unidad (p. ej., segunda al 50%). Repetible.
- Volumen: al alcanzar la cantidad mínima de ese SKU, el porcentaje se aplica a todas sus unidades.
- Una regla por SKU. No mezclar variantes o productos distintos; no acumular con otras promociones. La futura selección conserva prioridad, define desempate por ahorro real y luego ID estable; el descuento manual autorizado sustituye todas las automáticas.
- Centavos enteros y BigInt para totales; redondeo de RC4.1. No promediar precios de unidades gratuitas y pagadas. El motor entrega segmentos con cantidad y precio unitario. Conserva la cantidad física total.
 
## Integración pendiente
1. Diseñar migración candidata 018: revisión tipada de regla y evidencia de segmentos de precio. El modelo actual de ventas por SKU tiene un único precio unitario y clave determinista: no guardar promedios ni duplicar movimientos. Definir agrupación durable, idempotencia y compatibilidad de recibos y reportes históricos antes de modificar checkout.
2. Administración: tipos y parámetros de regla, vigencia, objetivos y permisos; cotización firmada y revalidación bajo bloqueos; cálculo por SKU.
3. Checkout: registrar segmentos exactos, stock agregado, pagos, costo, auditoría, recibos y reintentos. Comprobar límites y coherencia al COMMIT. Preparar información para RC7 devoluciones.
4. Respaldo/restauración, migración 17 a 18, Chromium, rol limitado y aceptación. No migrar instalación real hasta aprobar puertas y respaldo de origen restaurado.
 
## Validación de este incremento
node --test test/pos-quantity-promotions.test.js
La puerta completa validar-local.ps1 incorpora las seis pruebas sin cambiar el esquema 17 ni el comportamiento operativo. No se requiere reconstruir Docker. RC4.2 aceptada por confirmación del propietario, sin logs finales de restauración, auditoría ni npm audit adjuntos.
 
## Roadmap POS
RC1.1 terminal, RC1.2 confirmación, RC2 lector, RC3.1 pagos, RC4.1 descuentos manuales, RC4.2 promociones porcentuales, RC4.3 cantidades (actual), RC5 caja, RC6 tickets, RC7 devoluciones, RC8 clientes/crédito, RC9 consolidación; v2.3.0 estable tras aceptación. Seis de doce etapas aceptadas por el propietario; no equivale a certificación ni porcentaje de esfuerzo.

## Incremento 2 — Persistencia candidata 018
La migración añade kind (percent/bundle/nth/volume), group_qty y pay_qty a las revisiones de promociones. Las revisiones existentes permanecen percent con parámetros de cantidad nulos. Bundle utiliza 10000 bps para las unidades gratuitas; las demás reglas conservan porcentaje exacto. Repositorio y servicio nuevos administran las cuatro clases de reglas con autorización, objetivos estables, revisión esperada, historial y bloqueo común. No se exponen rutas todavía.

Los recibos históricos conservan pricing_version=4 (contrato anterior); el nuevo formato 5 permite hasta 40 SKU y 80 segmentos de venta, con uno o dos segmentos por SKU. Cada segmento mantiene una venta y su movimiento real, sin descontar la cantidad completa dos veces. Los segmentos de cantidad referencian la misma revisión y precio original; regular tiene 0 bps, discounted tiene los puntos base de la regla. Una regla no alcanzada se registra como partida normal, sin evidencia de aplicación. PostgreSQL verifica al COMMIT cantidades gratuitas/descontadas según grupo y umbral, consistencia de identificador, revisión, original, código, costo y precio efectivo; rechaza combinación con descuento manual y comprueba el total pagado. No se modifican importes históricos. El chequeo de selección óptima, vigencia actual, coincidencia de objetivo y disponibilidad bajo bloqueos se integra posteriormente en checkout; las restricciones de persistencia no sustituyen esa lógica. Para nuevos segmentos, usar IDs deterministas por carrito, stock y segmento, con un movimiento por segmento y bloqueo previo del stock agregado.

Se agregan dos pruebas: parámetros/permisos y migración 17→18 repetible con ventas anteriores, segmentos bundle/nth/volume, rollback por exceso de unidades gratuitas y umbral no alcanzado. La aplicación, auditoría operativa, restauración y Compose siguen en RC4.2/esquema 17. El arranque rechaza 18 intencionalmente. No ejecutar 018 sobre la base de trabajo: falta conectar interfaz, checkout, idempotencia, auditoría y respaldos. Validar exclusivamente mediante validar-local.ps1 (laboratorio SQL); aún no se ha ejecutado la puerta sobre este incremento.

## Incremento 3 — Administración y simulador
Se reutiliza el módulo /pos/promociones y su permiso pos:discount. El listado añade filtro de tipo y descripción de regla, el editor muestra los campos de grupo, unidades pagadas y porcentaje que correspondan. El simulador local usa centavos enteros y cantidades de ejemplo independientes del inventario; no realiza solicitudes ni guarda datos. Las reglas aplican por SKU aunque el objetivo sea una categoría, marca, producto o todo el catálogo. No se mezclan artículos.

En esquema 17, el módulo mantiene el alta/edición porcentual existente; los tipos bundle/nth/volume son sólo simulación. El servidor rechaza su guardado con 409, aunque se manipule el formulario. En esquema 18 de laboratorio, el controlador utiliza el repositorio tipado, conserva revisiones y valida parámetros; la aplicación operativa aún rechaza iniciar con esquema 18. El cobro avanzado y el selector definitivo de reglas siguen pendientes. La migración 018 permanece sin montar. No aplicarla en la instalación real.

Tres nuevas pruebas de formulario, renderizado y simulador; se extiende la prueba SQL para comprobar el bloqueo de guardado en 17 y la persistencia tipada en 18. Ejecutar validar-local.ps1 sobre el HEAD exacto. Si pasa, se puede reconstruir sólo app en esquema 17 para revisar el simulador y mantener las promociones porcentuales operativas. No se han ejecutado las pruebas ni verificado visualmente Chromium en este incremento.

## Continuación consolidada
El propietario solicitó agrupar las etapas restantes del roadmap. Este documento conserva el historial de incrementos; las restricciones de montaje de los incrementos anteriores se sustituyen en la candidata final por el procedimiento de [RC9](POS-RC9.md). No migrar la instalación sin aprobar la puerta única y restaurar el respaldo de origen.
