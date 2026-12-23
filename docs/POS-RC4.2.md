# POS RC4.2 — Promociones automáticas (incremento 1)
Base: RC4.1, esquema 16. Rama independiente. El motor puro y sus pruebas no se conectan aún al POS ni modifican la base. No cambia la versión operativa ni autoriza desplegar promociones.
 
## Decisiones propuestas
- Porcentaje de 0.01 a 100.00, en puntos base enteros; cálculo por unidad y redondeo RC4.1.
- Ámbitos: todos, modelo, SKU exacto, marca, categoría. Identidades canónicas del catálogo, nunca campos enviados por el navegador.
- Vigencia [inicio, fin), fechas persistidas como timestamptz; interfaz en America/Mexico_City.
- Una promoción por partida: mayor prioridad, luego porcentaje mayor, luego ID ascendente. Sin acumulación.
- Un descuento manual positivo autorizado por admin sustituye las promociones de todo el carrito; sin descuento manual se seleccionan promociones automáticas. Mostrar claramente el reemplazo antes de cobrar.
- No se incluyen 2x1, descuentos fijos ni volumen (RC4.3).
 
## Próximos incrementos obligatorios
1. Persistencia esquema 17: reglas administrables, permisos admin, validaciones, estado, vigencia, revisión y eventos auditables; evitar pérdida de identidad al renombrar clasificaciones.
2. POS: obtener reglas y metadatos del catálogo desde PostgreSQL; cotización firmada por partida; revalidar reglas, identidad, precios y disponibilidad bajo bloqueos ordenados en checkout. Si una regla cambia o vence, solicitar nueva confirmación antes de cobrar.
3. Registrar por partida precio original/neto, puntos base, fuente y evidencia inmutable de la promoción; adaptar restricciones diferidas, auditoría, reintentos idempotentes y recibos. Preservar íntegramente operaciones de esquemas 15 y 16. Pagos sobre total neto; sin reescribir precios del catálogo.
4. Administración visual y POS: permisos, CSRF, fechas explícitas, validación de formulario, subtotal y ahorro, motivo manual, confirmación de cambios, recibo.
5. Pruebas SQL de migración 16→17, concurrencia y expiración, permisos, reintentos, integridad y respaldo/restauración; Chromium y aceptación local con datos sintéticos.
 
## Pruebas de este incremento
node --test test/pos-promotions.test.js
También se ejecutan mediante npm test y la puerta local completa. No aplicar una migración ni levantar un entorno real para evaluar únicamente el motor puro.

## Incremento 2 — Persistencia candidata
Se incorpora db/017-pos-promotions.sql, repositorio de revisiones y servicio de administración. La revisión 1 crea la promoción; cada edición o desactivación agrega una revisión completa con actor y hora asignada por PostgreSQL. No hay eliminación física ni modificación de revisiones por el rol de aplicación. Un bloqueo transaccional común y la revisión esperada rechazan actualizaciones perdidas. Límite de 1000 identificadores, historial de las últimas 100 revisiones por consulta. El permiso de administración reutiliza pos:discount (sólo admin). El trigger comprueba el rol del actor y la secuencia; la identidad de sesión debe seguir verificándose en la futura capa HTTP.

La migración es candidata: únicamente las pruebas de laboratorio la aplican. El esquema operativo, Compose, versión del paquete, respaldo/restauración y comprobación de arranque permanecen en 16 intencionalmente. No ejecutar 017 sobre wesports-pg. Antes de exponer la administración o activar el esquema 17, conectar selección de identidades de catálogo (ID estable para producto/SKU; resolver renombrados y reutilización de nombres de marca/categoría sin reasignar reglas accidentalmente), integrar huellas de revisiones en manifiesto y auditoría, validar restauración con historial, y adaptar el POS y sus recibos. No hay rutas HTTP nuevas ni cambios de cobro aún.

Pruebas nuevas: test/pos-promotion-persistence.test.js (autorización, migración repetible en laboratorio, revisión obsoleta, historial y controles SQL). Ejecutar la puerta local completa con PostgreSQL efímero; no basta una ejecución sin WESPORTS_PG_TEST=1.

## Incremento 3 — Administración visual
Se incorporan cinco rutas /pos/promociones protegidas por autenticación, permiso pos:discount y CSRF global para POST. Menú exclusivo de admin, listado con filtro de estado, editor y últimas 100 revisiones. La búsqueda de objetivos devuelve hasta 50 coincidencias por ámbito más la selección anterior. Producto y SKU usan ID estable; marca y categoría usan UUID nuevo persistente, conservado al renombrar y distinto al recrear. El motor deberá recibir estas identidades en la futura integración de POS (campos model, sku, brand, category); nunca etiquetas del cliente. El formulario usa horario CDMX UTC−06:00 para 2023–2099 y minutos completos; si cambian reglas horarias se deberá actualizar este contrato.

En esquema 16 se muestra una vista previa sin datos simulados: búsqueda de catálogo y guardado bloqueados, también en servidor. No se monta ni aplica 017. En laboratorio se prueban el formulario, las vistas, el contrato de rutas, los identificadores y el servicio de persistencia. No se afirma validación integral ni funcionamiento de cobro. Antes de habilitar esquema 17 hay que completar recibos, auditoría, restauración (incluidas las identidades UUID), validación de rol limitado y pruebas de navegador. Las pantallas pueden revisarse en esquema 16 reconstruyendo exclusivamente app tras pasar pruebas locales, sin cambiar postgres ni volúmenes.

## Incremento 4 — Integración candidata con POS y recibos
En laboratorio con esquema 17, el carrito usa reglas actuales e identidades estables del catálogo. Cotización firmada v4 incluye ID, revisión y porcentaje de la regla seleccionada por partida. Bajo bloqueo de promociones y de identidad/stock, se recalcula con las reglas vigentes a la hora de confirmación y se rechaza una diferencia antes de registrar la venta. El descuento manual autorizado sustituye las promociones; no se acumula. El servidor calcula el total neto, valida pagos, conserva original y efectivo, y enlaza cada partida promocional con la revisión inmutable mediante FK. La restricción diferida verifica importes, vigencia, porcentaje y no acumulación manual. Los reintentos ya registrados comparan evidencia y pagos, no vuelven a aplicar reglas actuales. Cotizaciones v3 deben recargarse tras migrar. Los recibos anteriores permanecen sin evidencia promocional. La auditoría distingue descuentos manuales y automáticos en esquema 17.

La aplicación operativa sigue en esquema 16 con el comportamiento RC4.1. El arranque con esquema 17 continúa bloqueado intencionalmente: falta actualizar Compose, arranque, manifiesto/huellas de respaldo y restauración de revisiones e identidades UUID, pruebas con rol limitado y Chromium. No aplicar 017 ni habilitar esquema 17 en la instalación de trabajo. Ejecutar la puerta local para probar la migración candidata y el cobro SQL; las nuevas pruebas no equivalen a validación integral. Revisar dependencias moderadas reportadas por npm antes de liberar.

## Incremento 5 — Candidata de consolidación
A partir de este incremento el paquete se identifica como 2.3.0-rc.4.2. Compose monta la migración 017 como /docker-entrypoint-initdb.d/18-pos-promotions.sql para instalaciones vacías. El arranque admite 16 (modo RC4.1 sin promociones) y 17 (promociones activas). En volúmenes existentes no se ejecuta la migración automáticamente. Los manifiestos distinguen esquema 16 y 17; en 17 incluyen conteos de revisiones y huellas de las revisiones, clasificaciones con UUID y partidas POS. La restauración de esta rama exige respaldo 17; para restaurar respaldo 16 utilizar el commit anterior dd2af4e4034a1e123f7cc1238865c4b8e843bc46 con su Compose y scripts. La auditoría comprueba secuencia de revisiones. El laboratorio con rol limitado comprueba permisos e identidad de clasificación; Chromium crea una promoción por SKU, vende a precio promocional y comprueba recibo y saldo; el smoke de respaldo exige evidencia promocional restaurada. Estos cambios están pendientes de ejecutar, no equivalen a aceptación.

## Puertas de liberación
1. Validar HEAD con ambas puertas locales, revisar salida de npm audit --omit=dev (incluye moderadas), no usar audit fix sin analizar alcance.
2. Antes de migrar la instalación real 16: detener app y otros escritores. Con código dd2af4e (o RC4.1 original compatible), respaldar y restaurar en proyecto nuevo, conservar origen y manifiesto. No borrar volúmenes. Si ya se actualizó el código, volver temporalmente a ese commit con árbol limpio para ejecutar respaldo/restauración y reconstruir la imagen app de origen sin iniciar el servicio, después regresar a la rama RC4.2 con app aún detenida. Usar Git Bash, directorios nuevos y nombres distintos. Verificar restauración y auditoría antes de continuar.
3. En RC4.2, recrear sólo postgres preservando su volumen, comprobar esquema 16, ejecutar como owner psql -v ON_ERROR_STOP=1 -f /docker-entrypoint-initdb.d/18-pos-promotions.sql y verificar max(version)=17. Sólo tras COMMIT reconstruir/iniciar app. Auditar y realizar aceptación. No bajar de esquema ni ejecutar código RC4.1 contra esquema 17. En caso de fallo, conservar origen y respaldo; recuperación en un entorno aislado. No usar down -v sobre origen.
