# Historial y notas técnicas de desarrollo

> Archivo histórico del README anterior de WESPORTS. Conserva el contexto de las entregas previas; las referencias a esquemas, candidatas y pasos antiguos no son instrucciones vigentes. Para instalar 2.4.0 utiliza la [guía actual](INSTALACION.md). Para cambios de versión consulta el [CHANGELOG](../CHANGELOG.md).

# WESPORTS — Experience Edition

![Version](https://img.shields.io/badge/version-2.4.0-2563EB)
![License](https://img.shields.io/badge/license-MIT-green)
![Node.js](https://img.shields.io/badge/Node.js-22-339933)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-17-4169E1)
![Docker](https://img.shields.io/badge/Docker-Compose-2496ED)
![Deployment](https://img.shields.io/badge/deployment-self--hosted-orange)

**Gestión comercial integral, punto de venta y analítica local.**

WESPORTS reúne catálogo, inventario, pedidos, ventas, promociones, caja, clientes y crédito en una aplicación autohospedada. Experience Edition incorpora un sistema visual compartido, navegación reorganizada, temas claro y oscuro y mejoras de interacción en el POS.

[Instalación](INSTALACION.md) · [Manual de usuario](USUARIO.md) · [Sistema de diseño](WESPORTS-EXPERIENCE.md) · [Historial de versiones](../CHANGELOG.md) · [Licencia MIT](../LICENSE)

**Versión:** 2.4.0 · **Esquema PostgreSQL:** 21. No requiere migración desde una instalación con esquema 21. Distribución de código fuente, orientada a uso local; no es un servicio de nube ni una certificación de producción.

## Características

| Módulo | Capacidades |
|---|---|
| Productos | Clasificaciones, variantes/SKU, galería, archivado, filtros, CSV y alta integrada |
| Inventario | Existencias por modelo/SKU, costos, precios, mínimos, transferencias, movimientos y conciliación |
| Ventas y POS | Carrito, escaneo, registro atómico, pagos mixtos, promociones, tickets y devolución integral |
| Caja | Apertura por usuario, entradas, retiros, arqueo y corte |
| Clientes y crédito | Límite, saldo, cargos y abonos por operación; gestión administrativa |
| Pedidos | Gestión unificada de partidas y reservas, conciliación, cobertura, estados e historial |
| Dashboard | Indicadores por periodo, ranking de modelos y alertas |
| Reportes | Comparativos por mes y modelo, Excel, CSV y vista imprimible PDF |
| Asistente | Analítica predictiva local, tendencias, reposición y señales atípicas |
| Administración | Roles, sesiones persistentes, protección CSRF, límites de consultas |
| Operación | Docker, migraciones versionadas, respaldo y restauración aislada |

**Alcance:** operación local. El POS registra importes declarados, no procesa pagos bancarios ni emite CFDI. No incluye devoluciones parciales ni devolución automática de créditos con abonos. La base nueva se crea vacía; no incluye datos de clientes. El asistente es analítica local, no un LLM ni una API externa. No constituye certificación de producción.

**Tecnologías:** Node.js 22 · Express 4 · EJS · PostgreSQL 17 · Docker Compose · Chromium en laboratorio local.

## Historial de desarrollo (versiones anteriores)

Las siguientes secciones describen entregas históricas, no instrucciones de migración para v2.4.0.

### RC1 de v2.2.0 — Stock físico, reservado y disponible

Esquema 11. Reservas manuales acumuladas por registro de inventario, con motivo, actor, revisión y auditoría independiente de movimientos físicos. La venta, transferencia y ajuste no pueden consumir unidades reservadas. Todos los registros existentes conservan sus cantidades y empiezan con cero reservas. Ver [guía de actualización RC1](INVENTARIO-RC1.md). No se asignan reservas automáticamente a pedidos o clientes.

## Versión 2.1.0 — Product Management (histórico)

Base consolidada para evaluación local, esquema PostgreSQL 10. La vista Productos conserva la URL /catalogo; Inventario es un módulo operativo independiente. Ambas vistas conservan filtros modales, paginación y permisos. Se incluye diagnóstico de integridad y conciliación individual desde terminal administrativa. Sin nuevas dependencias en esa etapa.

[Guía de actualización y aceptación v2.1.0](PRODUCTOS-STABLE.md) · [Manual de usuario actualizado](USUARIO.md).

Las secciones RC siguientes son un historial de incorporación de funcionalidades, no instrucciones acumulativas para una instalación que ya usa esquema 10.

## Correcciones v2.0.1

Separación de tarjetas, confirmación local accesible, avisos por tipo y bloqueo de borrado o cambio de código del catálogo mientras exista inventario asociado. Altas/cambios de código de inventario por HTTP validan el catálogo con bloqueo de fila PostgreSQL. No requiere migración ni modifica datos previos; las importaciones históricas pueden conservar códigos sin catálogo. No es una restricción FK global para escrituras SQL externas.

## Product Management RC1 (esquema 5)

Nombre comercial, categoría y marca opcionales por modelo, con búsqueda y edición. Las etiquetas son texto libre; todavía no hay administradores independientes de categorías/marcas, variantes, múltiples imágenes ni archivado. Los códigos y referencias existentes permanecen intactos. En instalaciones previas de esquema 4, respaldar con v2.0.1, detener app, aplicar db/005-product-metadata.sql como wesports_owner, y reconstruir. Un volumen nuevo ejecuta automáticamente la migración. Ver [guía de actualización](PRODUCTOS-RC1.md).

## Modales y carga masiva (RC1.1)

Alta, edición y detalle desde el catálogo con diálogos nativos y rutas completas de respaldo. Plantilla CSV UTF-8 compatible con Excel, 1–10 registros y una imagen por producto; importación de altas únicamente, con validación y transacción de lote. No cambia el esquema 5. Ver docs/PRODUCTOS-RC1.md.

## RC2 — Clasificaciones (esquema 6)

Categorías y marcas administrables desde Catálogo > Clasificaciones. Selección en alta/edición; la carga masiva exige nombres existentes (sin distinguir mayúsculas). La migración reúne etiquetas anteriores y unifica duplicados por lower(btrim), conservando una forma determinista. FK con renombrado en cascada y eliminación restringida. Aplicar db/006-classifications.sql como propietario después de 005. Ver [guía RC2](PRODUCTOS-RC2.md).

## RC3 — Variantes de catálogo (esquema 7)

Variantes independientes del producto: SKU único entre variantes, talla, color y código de barras opcional. Alta, edición, consulta y baja protegida del producto con variantes. Sin asignación ni venta por variante todavía. Aplicar db/007-product-variants.sql como propietario después de 006. Ver [guía RC3](PRODUCTOS-RC3.md).

## RC3.1 — Inventario y ventas por variante (esquema 8)

Registro de stock independiente por SKU, con transferencias iniciales desde el saldo sin asignar y conservación de ventas históricas. FK protege el SKU vinculado; precio, costo, venta y cancelación reutilizan la lógica transaccional existente. Ver [guía RC3.1](PRODUCTOS-RC3.1.md).

## RC4 — Galería (esquema 9)

Hasta seis imágenes por producto, miniaturas en detalle y administración mediante modal. La imagen principal se conserva; puede intercambiarse con una adicional. Se bloquea la baja del modelo mientras existan imágenes adicionales. La carga de imágenes adicionales es individual después del alta, y el CSV conserva su formato. Ver [guía RC4](PRODUCTOS-RC4.md).

## RC5 — Ciclo de vida (esquema 10)

Productos activos y archivados, filtro del catálogo, reactivación y protección de operaciones nuevas. Los registros de inventario siguen visibles y las cancelaciones conservan su comportamiento. Ver [guía RC5](PRODUCTOS-RC5.md).

## RC6 — Administración avanzada del catálogo

Búsqueda global en PostgreSQL, filtros por categoría, marca y estado, ordenamiento, paginación de 12/24/48 registros y vistas tarjetas/tabla. Las acciones conservan los permisos y modales existentes. Sin migración adicional (esquema 10). Ver [guía RC6](PRODUCTOS-RC6.md).

## Instalación local de v2.4.0

Requiere Docker con contenedores Linux y Docker Compose. Clona este repositorio o extrae el código fuente de la Release. Desde su carpeta, copia `.env.example` a `.env` (archivo local, no subirlo). Generar tres secretos independientes (por ejemplo, repetir por separado el comando de Node.js para cada valor):

~~~sh
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
~~~

Asignar SESSION_SECRET, POSTGRES_OWNER_PASSWORD y POSTGRES_APP_PASSWORD. El último requiere al menos 16 caracteres. Mantener ALLOW_SIGNUP=false salvo para altas iniciales controladas; ENABLE_UPLOADS=false permite deshabilitar carga de imágenes.

~~~sh
docker compose -p wesports-pg up -d --build --wait
~~~

Abrir http://localhost:3000. PostgreSQL usa el volumen nuevo pg17_data y las imágenes pg_uploads del proyecto wesports-pg. La base no publica su puerto. El esquema se crea al inicializar un volumen vacío; los secretos del archivo .env no cambian por sí solos las contraseñas de un volumen existente. No usar docker compose down -v sobre información que se desea conservar.

La cuenta de la aplicación no es superusuario y no puede crear tablas ni borrar ventas. La cuenta wesports_owner es exclusiva de administración e inicialización. No exponer el servicio públicamente. Para conexión externa autorizada se admite DATABASE_URL con configuración TLS apropiada; validar el esquema antes del uso.

## Actualización de una instalación existente

Si ya tienes esquema 21 y una copia verificada, actualiza únicamente la aplicación; no vuelvas a ejecutar migraciones. Desde esquema 17 sigue el [procedimiento POS](POS-RC9.md): respaldo y restauración compatibles con el origen, ensayo aislado y migraciones 018–021 en orden, con auditoría posterior. Desde esquemas anteriores, sigue las guías intermedias (incluida [v2.2.0](INVENTARIO-PEDIDOS-STABLE.md)) según la versión instalada. Nunca ejecutes migraciones indiscriminadamente ni elimines los volúmenes de trabajo.

## Sesiones persistentes

Se almacenan en PostgreSQL con identificador SHA-256, JSON server-side, caducidad máxima absoluta de ocho horas y limpieza por lotes cada 15 minutos. Cerrar sesión revoca el identificador e impide reutilizarlo; los registros revocados sin datos se retienen temporalmente para evitar resurrección por escrituras tardías. Passport cambia el identificador al iniciar sesión. Los permisos se consultan de nuevo en cada solicitud. Las cookies conservan HttpOnly y SameSite=Lax; usar HTTPS y COOKIE_SECURE=true en un despliegue correctamente configurado (TLS/proxy aún pendientes). No guardar contraseñas en sesión. La tabla contiene información sensible, aplicar controles de acceso y respaldo.

## Seguridad avanzada

Límites de ventana fija a partir de la primera solicitud, compartidos entre procesos y persistidos en PostgreSQL. Los contadores se incrementan de forma atómica y sólo guardan claves HMAC; no almacenan correos ni direcciones IP en claro. Un exceso devuelve HTTP 429 con Retry-After. Si el almacén falla, se devuelve 503 y no se omite el control. Limpieza por lotes cada 15 minutos.

| Operación | Límite |
|---|---|
| General por IP directa (incluye recursos estáticos, excepto /healthz) | 600 / 5 min |
| Login por IP | 30 / 15 min |
| Login por cuenta normalizada (incluye intentos correctos) | 10 / 15 min |
| Registro por IP | 5 / hora |
| Edición de perfil por usuario | 10 / 15 min |
| Carga de imágenes por usuario | 20 / 15 min |
| Escrituras por usuario o IP | 120 / 5 min |

No se confía en X-Forwarded-For. En redes compartidas o detrás de Docker/proxy los clientes pueden compartir IP; revisar los límites y configurar explícitamente proxies confiables antes de producción. El login ejecuta una comparación bcrypt aun si la cuenta no existe para reducir diferencias de tiempo observables (no garantiza tiempo constante). El límite por cuenta puede causar bloqueo temporal incluso por intentos de terceros; no equivale a bloqueo permanente ni sustituye MFA. Cambiar SESSION_SECRET invalida sesiones y reinicia la identidad de los contadores. No usar secretos diferentes entre instancias.

CSP restringe scripts, estilos y fuentes a recursos locales; bloquea scripts y estilos inline, objetos, marcos y formularios externos. Las imágenes admiten recursos locales y data. HSTS se emite sólo para HTTPS detectado por Express; TLS y proxy de producción aún requieren configuración y validación. CI incluye SAST y escaneo de secretos del árbol activo. El flujo de auditoría de historial sólo se ejecuta en repositorios privados y no publica valores ni ubicaciones de hallazgos. No sustituye revisión manual de privacidad y derechos.

## Interfaz v1.5.0

Las 18 vistas EJS comparten una navegación lateral responsiva, tema claro/oscuro con preferencia local, componentes CSS propios, formularios etiquetados, búsquedas locales y estados vacíos. Las acciones conservan los permisos y los formularios POST con CSRF. Desde v2.1.0 se muestran confirmaciones y notificaciones en diálogos propios, con respaldo sin JavaScript; el servidor conserva sus validaciones. El nuevo diseño utiliza únicamente CSS y JavaScript locales, sin CDN ni scripts inline. No cambia el esquema, las rutas, ni las dependencias de ejecución.

Consultar [la guía de interfaz](UX-UI.md). Las pruebas de navegador de CI emplean datos sintéticos en Docker; las capturas no contienen datos de clientes. El resumen comercial se incorpora en v1.6.0 y las operaciones avanzadas de inventario en v1.7.0.

## Resumen comercial v1.6.0

Disponible en /resumen para usuarios autenticados, desde la navegación lateral. Periodos de 7, 30 y 90 días naturales incluyendo hoy, en America/Mexico_City. Indicadores y gráficas se calculan en PostgreSQL, sin datos simulados ni librerías adicionales de ejecución. Las ventas y pedidos son exclusivamente del usuario autenticado; el inventario es compartido, igual que en los módulos existentes. No se amplían privilegios de admin.

[Definición de indicadores y limitaciones](DASHBOARD.md). Se conservan las 37 rutas originales y se añade una ruta GET de lectura. La v1.6.0 usaba el esquema 3. La v1.7.0 conserva el resumen y requiere esquema 4.

## Inventario y ventas avanzadas v1.7.0

- Precio unitario y costo estimado en MXN (centavos enteros), opcionales; cero es distinto de dato faltante.
- Mínimo configurable por modelo (5 por defecto). Cero desactiva sólo alerta de existencias bajas; agotado siempre visible.
- La venta conserva precio y costo del registro en ese momento, con control de revisión contra cambios concurrentes.
- Movimientos transaccionales por alta, ajuste, venta, cancelación y baja; saldo de migración explícito. Vista de los últimos 100 movimientos, restringida a admin y almacén.
- Resumen con ingreso registrado y cobertura de precios; utilidad bruta estimada del usuario sólo visible con rol admin. No implica utilidad neta, cobro o factura.

Consultar [la guía de inventario avanzado](INVENTARIO-AVANZADO.md) para migración, permisos y límites. Los registros históricos conservan importes desconocidos; no se reconstruyen ventas antiguas con precios actuales.

## Reportes y analítica v1.8.0

GET /reportes: ventas propias (confirmadas/canceladas), comparación mensual, desglose por modelo, detalle e importes con cobertura. Movimientos compartidos sólo para admin/almacén. Filtros por fecha (hasta 366 días), código exacto y estado; límite de 5,000 registros sin truncamiento silencioso. Exportación XLSX nativa con hojas separadas, CSV de detalle y vista completa para imprimir/guardar PDF en el navegador. El reporte no modifica datos ni requiere migración desde v1.7.0 (esquema 4).

Consultar [la guía de reportes](REPORTES.md). Sin nuevas dependencias de ejecución.

## Asistente comercial v1.9.0

GET/POST /asistente: consultas en español por tema, resumen ejecutivo, tendencia semanal, pronóstico a 7 días, sugerencias de reposición y señales atípicas. Motor local no generativo, sin API externa, sin claves ni ejecución de instrucciones; selección de media móvil de 7/28 días mediante backtest de 14 días. Ventas propias, inventario compartido, utilidad sólo admin. Consultas comerciales SQL fijas en transacciones READ ONLY, límite de 20 análisis por usuario cada 5 minutos, CSRF y sesión. Sin nuevas dependencias ni migración desde esquema 4.

Consultar [alcance, metodología y seguridad](ASISTENTE.md).

## Roles

El puesto no concede privilegios. Cuentas nuevas y cuentas históricas sin rol reconocido reciben consulta. El servidor aplica permisos aunque se manipulen formularios; los pedidos y ventas conservan control por propietario incluso para admin.

| Rol | Catálogo e inventario (escritura) | Ventas y pedidos (escritura) |
|---|---|---|
| admin | Sí | Sí |
| almacen | Sí | No |
| ventas | No | Sí |
| consulta | No | No |

Habilitar temporalmente ALLOW_SIGNUP=true para dar de alta una cuenta inicial y deshabilitar después. Un operador autorizado consulta el ID en la base y asigna el rol mediante:

~~~sh
docker compose -p wesports-pg exec app node src/cli/set-role.js ID_USUARIO admin
~~~

No sustituir el ID por correo. La baja física de cuentas permanece suspendida para preservar el historial. La administración gráfica de usuarios queda pendiente.

## Transacciones

- Venta: bloqueo de fila de inventario, validación de cantidad, descuento e inserción en una sola transacción SQL.
- Idempotencia: el ID del formulario identifica una solicitud; repetirlo no vuelve a descontar. Abrir otro formulario para otra venta.
- Cancelación: conserva la venta, cambia su estado y devuelve existencias una sola vez. El endpoint histórico /eliminarventa/:id es POST con CSRF y permiso; no borra registros.
- Ventas históricas sin vínculo verificable se conservan como legacy. No se cancelan automáticamente.
- El formulario de edición de existencias exige stockRevision vigente. Las llaves foráneas bloquean la eliminación de inventario vinculado a ventas. No se permite cambiar su código.
- Las cantidades son enteras y no negativas en inventario, positivas en ventas y detalles; la base impone restricciones y unicidad de códigos, correos y pedidos.

## Arquitectura modular v1.4.0

La versión 2.1.0 conserva la arquitectura modular y los contratos históricos, ampliados con productos, variantes, imágenes, filtros y conciliación. Requiere esquema PostgreSQL 10. Usar los mismos volúmenes y secretos al actualizar. Respaldar antes de actualizar y no borrar volúmenes.

| Capa | Responsabilidad |
|---|---|
| src/index.js | Arranque, comprobación de esquema y mantenimiento periódico |
| src/app.js | Composición de Express y orden de middleware |
| src/config/ | Directorios compartidos de vistas, archivos estáticos y cargas |
| src/routes/ | Declaración de métodos, URLs, autenticación y permisos |
| src/controllers/ | Solicitudes HTTP, respuestas y composición de casos de uso |
| src/services/ | Reglas de negocio, transacciones y control de concurrencia |
| src/repositories/ | Consultas SQL parametrizadas por dominio, incluido stock transaccional |
| src/validators/ | Validaciones de identidad, imágenes, cantidades y formularios |
| src/middleware/ | Seguridad, CSRF, carga de imágenes, errores y contexto de vistas |
| src/errors/ y src/utils/ | Errores de negocio y utilidades comunes |
| db/ | Esquema y migraciones existentes, sin modificación |

Los módulos funcionales son autenticación/perfil, catálogo, inventario, ventas y pedidos (incluidos detalles de playeras). Las fachadas de seguridad y repositorios mantienen compatibilidad con CLI y pruebas existentes. Los identificadores históricos y las URLs no se cambian. Consultar [la guía técnica](ARQUITECTURA.md) para contratos, extensiones y pruebas.

## Desarrollo

~~~sh
npm ci
npm test
~~~

Las pruebas de integración utilizan PostgreSQL local desechable de CI cuando WESPORTS_PG_TEST=1 y PG_TEST_PASSWORD está configurado. No apuntarlas a una base real. Consultar la ejecución de CI del commit exacto; la instalación y la compilación no prueban por sí mismas la migración de datos.

## Respaldo y recuperación

La v2.0.0 incluye procedimientos offline de copia de datos y archivos, verificación y restauración en un proyecto Compose nuevo, sin restaurar sesiones ni contadores. Ver [guía de recuperación](RESPALDO.md). Nunca usar un respaldo no confiable ni compartirlo públicamente.

## Límites y recomendaciones operativas

- Exportación, conciliación y restauración verificadas de datos históricos e imágenes, si existen.
- TLS, configuración explícita de proxy, recuperación de cuenta, MFA y gestión de usuarios.
- Auditoría visual, accesibilidad y pruebas de producción.
- Validación de respaldo/recuperación con datos reales, rendimiento con cargas representativas y monitoreo.
- Mantener datos, secretos y respaldos fuera del repositorio.

[Política de seguridad](../SECURITY.md) · [Guía de contribución](../CONTRIBUTING.md) · [Guía de publicación](PUBLICACION.md).

RC3 Hotfix 1: alta opcional de hasta 10 variantes dentro de Agregar modelo, operación atómica y corrección del envío de formularios modales con campo action. Sin nueva migración (esquema 7).

RC3.1.1: Movimientos y Agregar inventario se abren en modales desde Inventario; las rutas directas siguen disponibles. No requiere nueva migración (esquema 8).

RC4.1: notificaciones flash y errores de operaciones modales se muestran en diálogo global; tarjetas de catálogo/inventario con acciones en cuadrícula e iconos locales; edición de inventario en modal. Sin nueva migración (esquema 9).

RC6.1: filtros avanzados en diálogo de catálogo e inventario; inventario paginado en PostgreSQL, con filtros de stock, estado, marca y categoría. Sin migración.

RC6.2: Productos con acciones compactas y menú de tres puntos; inventario en tabla predeterminada y tarjetas opcionales; acceso directo al inventario por producto, alta inicial de existencias por modelo o SKU en la misma transacción. Sin migración. La galería adicional continúa administrándose después del alta.

RC6.3: acceso local desde localhost:3000 o 127.0.0.1:3000 con CSRF vigente; credenciales incorrectas generan aviso común sin revelar si existe la cuenta. Bloqueos de origen/CSRF y límite de intentos tienen página de acceso recuperable. Sin migración.

## RC7.0 — Diagnóstico inicial de integridad

Ejecutar `docker compose -p wesports-pg exec -T app npm run --silent audit:integrity` para consultar inconsistencias y referencias históricas. Solo lectura, sin migración. Ver [guía de conciliación](PRODUCTOS-RC7.md).

RC7.1: plan de conciliación de solo lectura (`docker compose -p wesports-pg exec -T app npm run --silent plan:reconcile`). Identifica candidatos SKU, bloqueos, pasos de revisión y advertencias históricas. No aplica cambios; sin migración.

RC7.2: conciliación explícita de un SKU exacto mediante comando local, token de revisión y administrador registrado. Requiere respaldo, revisión del plan y confirmación. No cambia cantidades ni precios; registra ajuste de cero unidades. Ver docs/PRODUCTOS-RC7.md. Sin migración.

RC7.3: protección de identidad comercial en operaciones normales de Productos, variantes, carga CSV y pedidos; códigos y SKU sin colisiones de mayúsculas, bloqueo de bajas o renombres con referencias comerciales y conciliación compatible. Sin migración; no reescribe registros históricos. Ver docs/PRODUCTOS-RC7.md.

RC2: Kardex individual por ID de inventario, con historial físico y reservas, filtros por tipo, paginación y saldos actuales. Consulta desde tabla o tarjetas mediante modal; conserva permiso inventory:write. Sin migración. Ver docs/INVENTARIO-RC2.md.

RC3: valoración económica global de inventario en MXN, accesible desde el resumen de existencias con permiso inventory:write. Costos, venta potencial y margen comparable para saldo físico, reservado y disponible; cobertura de datos explícita. Sin migración ni cambios de saldos. Ver docs/INVENTARIO-RC3.md.

## Licencia

Código distribuido bajo la [licencia MIT](../LICENSE). Las dependencias mantienen sus respectivas licencias.
