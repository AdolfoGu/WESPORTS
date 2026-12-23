# Historial de versiones

## v2.4.0 — WESPORTS Experience Edition

- Sistema visual compartido, temas claro y oscuro y navegación agrupada.
- POS con total accesible, salto al carrito y atajos F2, F4 y F8.
- Formularios adaptables, alternativa para fotografías ausentes, mejoras de filtros y accesos desde el resumen.
- Se conserva el esquema PostgreSQL 21, las reglas comerciales, los permisos y las dependencias de ejecución.
- Distribución independiente de código fuente bajo MIT.
- La auditoría de interfaz y sus límites se documentan en [WESPORTS EXPERIENCE](docs/WESPORTS-EXPERIENCE.md). Las pruebas con periféricos físicos y una auditoría integral de accesibilidad siguen fuera del alcance comprobado.


## v2.3.0 — Point of Sale (POS)
- Terminal POS con búsqueda y escaneo por SKU/código de barras, carrito y registro transaccional e idempotente de ventas.
- Pagos declarados en efectivo, tarjeta y transferencia; descuento manual autorizado, promociones porcentuales y por cantidad (NxM, cada N unidades y volumen), sin acumular reglas. Precios efectivos por segmento y conservación de costos.
- Apertura de caja por usuario, entradas, retiros, efectivo neto, arqueo y corte con motivo de diferencias.
- Comprobantes internos imprimibles, devolución integral con restitución de existencias y reembolso según importes originales.
- Clientes y crédito administrados por su propietario, límite, cargos, abonos por operación y reverso de crédito sin abonos. No se generan intereses ni se procesan pagos bancarios.
- Esquema PostgreSQL 21; migraciones aditivas 015–021, auditoría cruzada y respaldo/restauración de registros comerciales. Sin cambios de dependencias en la preparación final de versión.
- Validación integral, ensayo de migración y aceptación de RC9 reportados por el propietario sobre fde4c57. La preparación de versión 2.3.0 cambia únicamente metadatos, prueba de versión y documentación; ejecutar la puerta conjunta sobre el commit final antes de fusionar y etiquetar.
- Alcance de operación local; sin CFDI, devolución parcial ni devolución automática de crédito con abonos.


## v2.3.0-rc.4.1 — Descuentos manuales POS
- Descuento porcentual global aplicado a cada unidad, redondeo al centavo, motivo obligatorio y permiso exclusivo de administración.
- Guarda precio original por partida y precio efectivo en ventas, conserva costo y precio del inventario. Pagos y cambio sobre importe neto; idempotencia incluye descuento.
- Esquema 16 aditivo, auditoría y respaldo extendidos. Promociones automáticas quedan para RC4.2; sin nuevas dependencias. Validación local pendiente.

## v2.3.0-rc.3.1 — Registro de pagos y operación agrupada
- Esquema 15 aditivo, operaciones POS y vínculos a ventas sin modificar ventas históricas.
- Pago exacto o mixto, cambio sólo en efectivo, importes enteros y validación del servidor. Registro de pago declarado, no procesamiento bancario.
- Operación y partidas persisten con el mismo COMMIT; reintentos con mismos datos no duplican ventas. Bloqueo de cancelación individual de partidas pagadas.
- Auditoría y respaldo incluyen operaciones POS. Validación local pendiente; respaldo verificado antes de migrar.

## v2.3.0-rc.2 — Escaneo POS
- Captura dedicada de códigos con lector en modo teclado o entrada manual, Enter agrega una unidad, conserva ceros iniciales, respuesta inline y foco tras cada intento.
- Coincidencia exacta por código de barras, SKU o modelo simple; rechazo de ambigüedades incluso sin stock, variantes requeridas, archivados, precios ausentes y existencias comprometidas.
- Búsqueda manual también por código de barras. Escanear no registra una venta ni reserva. Sin cámara, migración ni dependencia nueva.
- RC1.2 aceptada por confirmación del propietario; RC2 pendiente validación local.

## v2.3.0-rc.1.2 — Venta POS atómica

- Confirma un carrito con una sola transacción y revisión de precios, identidad, reservas y saldos. Firma del servidor y claves por partida para evitar doble descuento.
- Reutiliza ventas individuales y movimientos físicos existentes; referencia común en Kardex. Sin cobro, ticket agrupado ni cancelación agrupada todavía.
- Sin migración ni dependencias nuevas; pendiente validación local.

## v2.3.0-rc.1.1 — Terminal POS y carrito

- Terminal protegida para ventas/admin, búsqueda de productos vinculados, cantidades, precios del servidor y carrito aislado por sesión.
- Sin cobros, ventas, reservas ni migración; no admite stock archivado, sin identidad exacta, sin precio o sin disponibilidad suficiente. Precio cero válido.
- Pruebas de servicio, HTTP, plantilla, permisos, Chromium y saldos. Pendiente aceptación local.

## v2.2.0 — Inventory & Order Management

- Consolida catálogo, stock físico/reservado/disponible, Kardex, valoración y planificación; reservas por pedido y SKU, partidas unificadas y ciclo operativo con trazabilidad.
- Auditoría de integridad comercial con 35 controles, manejo de concurrencia y verificación de respaldo/restauración aislada.
- Estado Listo para entregar: conserva reservas y saldo físico; permite volver a En preparación o cancelar con confirmación y trazabilidad. Sin convertir a venta.
- Migración aditiva 014 (esquema 14) de restricciones y guardas de estados, con verificación de preservación de saldos/eventos y restauración. Conserva contratos HTTP y dependencias. Los respaldos de esquema 13 se restauran primero con su versión original.
- Ajuste de aceptación Stable: sugerencia de cantidad al reservar desde cero, diferenciación entre saldo actual y objetivo, avisos de reserva sin cambios y confirmaciones con cantidades reales. Conserva el límite disponible y la liberación con cero.
- Pendiente validar el commit exacto antes de fusionar y etiquetar.
- La versión no incorpora POS, cobros ni conversión de pedidos en ventas. Es el punto de partida para v2.3.0.

## v2.2.0-rc.7.3 — Consolidación comercial

- Adquirir bloqueo compartido de identidad antes de pedidos/reservas/asignaciones en todas las entradas del flujo revisado; mantener revisión optimista y atomicidad.
- Regresión con bloqueo de identidad retenido, espera comprobada en pg_locks y FOR UPDATE NOWAIT sobre pedido; comprobar que las cuatro operaciones no adquieren primero el pedido.
- Conflictos de concurrencia PostgreSQL devuelven 409 recuperable, sin reintentar automáticamente escrituras.
- Restauración exige auditoría sin críticos después de comparar manifiesto; mismo esquema 13 y formato RC6. Si falla, no iniciar la app restaurada.
- Candidato a Stable sujeto a ambas puertas locales y aceptación.

## v2.2.0-rc.7.2 — Auditoría comercial ampliada

- Detecta referencias y propietarios inconsistentes incluso si una restauración omitió triggers de integridad; revisa identidades de catálogo en partidas sin reserva.
- Comprueba autoría de eventos de reservas, asignaciones y estados para pedidos existentes, eventos de estado huérfanos y transiciones incompatibles.
- Diagnóstico de solo lectura y recomendaciones manuales, sin reparar automáticamente ni modificar el esquema 13.
- Prueba de regresión PostgreSQL con corrupción sintética confinada a una transacción de laboratorio.

## v2.2.0-rc.7.1 — Laboratorio integral local

- Validador de integración con los mismos scripts de HTTP, transacciones de rol limitado, Chromium y respaldo/restauración del CI.
- Copia de HEAD, secretos efímeros, puerto 33001, preflight de proyectos, limpieza exclusiva y artefactos sintéticos.
- Sin migración ni cambios en la lógica comercial. Pendiente ejecución local antes de aceptar RC7.1.

## v2.2.0-rc.6.4 — Claridad de reservas en Pedidos

- Etiquetas y mensajes de reservas sin asignar, vinculación a productos y avance de reserva más intuitivos.
- Explica que las unidades previamente apartadas no se duplican al vincularlas; distingue la liberación de reservas.
- Requisitos de estados con cantidades concretas y gramática singular/plural. Sin cambios de reglas de negocio, rutas, esquema 13 ni dependencias.
- Pruebas de plantilla y navegador actualizadas sin reducir la cobertura funcional.

## v2.2.0-rc.6.3 — Visibilidad de estados

- El selector muestra los cuatro estados operativos, distingue el actual y deshabilita transiciones inválidas.
- Requisitos concretos según reservas pendientes y no conciliadas; sin alterar reglas del servidor ni esquema 13.
- Pruebas de plantilla, estados y Chromium antes/después de reservar.

## v2.2.0-rc.6.2 — Modal de estado operativo

- Cambiar estado abre un diálogo nativo centrado, con posición del botón y resumen invariables.
- Cierre con X, Volver o Escape, restauración de foco y descarte del formulario sin cambios; confirmación condicional de cancelación.
- Pruebas de geometría, teclado, temas y tamaños móviles. Sin cambios de esquema, dependencias o lógica comercial.

## v2.2.0-rc.6.1 — Pedidos UX Fix

- Alta de producto mediante un único desplegable nativo dentro de Productos del pedido, enfoque del buscador y resultados abiertos al buscar.
- Estado operativo compacto, formulario desplegable y confirmación contextual de cancelación. Checkbox normalizado, separación de cobertura y corrección de bordes con tokens claro/oscuro.
- Sin cambios de servicios, rutas, permisos, esquema 13 ni dependencias.

## v2.2.0-rc.6 — Order Management Reengineering

- Gestión unificada: selector de catálogo y variantes reales, partidas, disponibilidad, cobertura verificada y reservas sin doble captura.
- Conciliación explícita de apartados históricos sin modificar stock; no se infieren tallas ni se asignan automáticamente.
- Borrador, pendiente, preparación y cancelación con historial, liberación atómica y protección de otros pedidos. Sin conversión a venta hasta POS.
- Edición/eliminación de partida con confirmación de liberación, permisos y revisión de saldos.
- Migración aditiva 013 (esquema 13), auditoría de integridad, manifiesto de respaldo con huellas de pedidos y eventos. Sin nuevas dependencias.
- Los GET heredados conservan navegación y permisos; POST de doble captura se rechazan. Guía: docs/PEDIDOS-RC6.md.

## v2.2.0-rc.5 — Inventory Planning

- Planificación de solo lectura por disponibilidad, mínimos, demanda observada, cobertura y escenarios de plazo/protección; pronóstico global exclusivo de administración.
- Exportaciones Excel/CSV con filtros, límite explícito y permisos equivalentes a pantalla.
- Sin migración ni dependencias nuevas; compatible con esquema 12.

## v2.2.0-rc.4.1 — Stability Fix

- Corrige delimitadores PL/pgSQL de la migración 012 y comprueba los tokens CSRF por formulario.
- Conserva lógica, saldos, permisos y dependencias de RC4.

## v2.2.0-rc.4 — Order Reservations

- Reservas vinculadas a pedidos propios, modelo/SKU, revisión optimista, liberación e historial estructurado.
- Esquema 12 aditivo; conserva las reservas manuales e incluye respaldo, restauración y auditoría.
- No consume reservas automáticamente al vender ni incorpora caducidad o CRM independiente.

## v2.2.0-rc.3 — Inventory Valuation

- Valoración global exacta en centavos de saldo físico, reservado y disponible; subtotales y cobertura por unidades.
- Margen estimado comparable, porcentaje sobre ingresos potenciales con ambos importes y tratamiento de ceros y desconocidos.
- Modal con permiso inventory:write; sin cambios de saldos, esquema o dependencias.


## v2.2.0-rc.2.4 — Listing workspace layout

- Productos e Inventario comparten barra de búsqueda, filtros y selector segmentado de vista, con contexto y conteo agrupados.
- Acciones de administración en el encabezado, seis métricas de inventario en una sola banda con grupos de saldos y alertas.
- Adaptación responsive y pruebas de estructura y geometría. Sin cambios funcionales, dependencias ni migración.


## v2.2.0-rc.2.3 — Cierre técnico de auditoría

- Tokens de iconografía por función y primera columna fija en la tabla de inventario; disponibilidad junto al SKU y cobertura global explícita.
- Versión del pie centralizada en package.json; validación de ocultación de acciones no autorizadas.
- Pruebas de geometría en cinco anchos y dos temas, y cancelación con teclado sin ejecutar la venta.
- Sin migración adicional ni cambios de dependencias frente a RC2.2.


## v2.2.0-rc.2.2 — Correcciones de auditoría

- Sesiones vinculadas a las credenciales. Tras actualizar desde RC2.1 las cuentas deberán iniciar sesión de nuevo. Un cambio de clave invalida también las demás sesiones.
- Historiales propios de pedidos y ventas con búsqueda en servidor y páginas de 25 registros. Validación de imágenes JPEG/PNG mediante decodificación limitada y normalización.
- Registro según configuración, recuperación de errores, vista previa de reservas, confirmación con saldos y distinción entre historial físico y Kardex.
- Configuración HTTPS opcional para un proxy de confianza. Esquema 11 compatible, sin migración adicional.

## v2.2.0-rc.2.1 — Interfaz ERP compacta

- Navegación, indicadores y listados compactos en ambos temas. Resumen prioriza existencias y pedidos recientes.
- Inventario muestra los tres saldos en una banda, Productos separa las herramientas administrativas y Pedidos permite desplegar el alta.
- Confirmación de cancelación con modelo, fecha, unidades e importe. Cambios de presentación compatibles con esquema 11.

## v2.2.0-rc.2 — Kardex individual

- Consulta por ID de inventario (modelo o SKU), con saldos actuales y eventos de existencias y reservas separados por tipo.
- Responsable, motivo, referencia de venta, código histórico, filtro y paginación 25 eventos; modal con iconos existentes.
- Conserva historial global y autorización, sin nuevas migraciones ni cambios de saldos.


## v2.2.0-rc.1.3 — Consistent UI Icons

- Iconos SVG locales compartidos en navegación, búsqueda, formularios, acciones, filtros, exportaciones y ventanas modales.
- Límites de dimensiones conservados; gráficas e imágenes fuera de la regla de iconos. Etiquetas accesibles y temas preservados.
- Sin migración adicional, dependencias ni cambios de lógica comercial.


## v2.2.0-rc.1.2 — Search Icon Sizing

- SVG de acciones con tamaño intrínseco y límite CSS global, sin afectar gráficas.
- Lupa compacta en Productos, Inventario, Pedidos y Ventas; etiquetas accesibles y búsqueda conservadas.
- Pruebas de tamaño real en Chromium (escritorio/móvil, temas y modales).
- Corrige expectativa de migración de esquema 11 en prueba histórica. Sin migración adicional ni cambios de dependencias.


## v2.2.0-rc.1.1 — Inventory Icons

- Iconografía SVG local en indicadores, botones, vistas y acciones de filtros y reservas; conserva etiquetas accesibles y temas.
- Restaura lockfile de v2.1.0 y cambia únicamente versión raíz; ninguna actualización de dependencias.
- Sin migración adicional.


## v2.2.0-rc.1 — Stock Availability & Reservations

- Saldo físico, reservado y disponible; métricas globales y filtros por disponibilidad y reservas.
- Reservas manuales por registro de inventario desde Editar; motivo, actor, revisión e historial independiente.
- Restricción PostgreSQL de reserva no negativa y no superior a saldo físico; protección de ventas, bajas, transferencias y ajustes.
- Migración aditiva 011, sin reasignar pedidos históricos. Auditoría, respaldo y restauración incluyen eventos de reserva.
- Sin nuevas dependencias. Reservas por cliente/pedido, vencimiento y consumo directo pendientes.


## v2.1.0 — Product Management Stable

- Consolida RC1–RC7.3: clasificaciones, variantes, SKU, galería, ciclo de vida, carga CSV, alta integrada, filtros y vistas compactas.
- Conserva operaciones comerciales, protección referencial de aplicación, auditoría y conciliación individual.
- Manual actualizado, guía de actualización/aceptación y comprobación de auditoría y conciliación con cuenta limitada en Compose CI.
- Sin migración desde esquema 10, cambios de dependencias ni publicación del repositorio. Estabilidad local, no certificación de producción.


## v2.1.0-rc.7.3 — Referential Integrity

- Prevención transaccional de nuevas colisiones de códigos de producto y SKU; bloqueo de bajas y cambios de código con historial comercial.
- Variantes con inventario pendiente de vincular protegidas; pedidos con código ambiguo o producto archivado bloqueados.
- Carga CSV atómica, auditoría y conciliación conservadas; sin migración ni cambios retroactivos.


## v2.1.0-rc.7.2 — Controlled SKU Reconciliation

- Vinculación individual explícita de SKU exacto; token de estado y verificación de administrador registrado.
- Bloqueos transaccionales, auditoría previa/posterior, registro de movimiento sin cambio de unidades y revisión incrementada.
- Sin reparaciones masivas, sin alteración de ventas ni nueva migración.


## v2.1.0-rc.7.1 — Reconciliation Plan

- Plan de conciliación a partir de una instantánea consistente de solo lectura, con acciones recomendadas para los 15 hallazgos.
- Candidatos a vinculación por SKU exacto y bloqueos explícitos por colisión, historial, archivo, saldo sin asignar o movimientos inconsistentes.
- Ninguna reparación automática; no modifica esquema ni datos.


## v2.1.0-rc.7.0 — Integrity Audit Preview

- Diagnóstico SQL de solo lectura de inventario, catálogo, SKU, pedidos, ventas y movimientos.
- Separa errores de integridad de advertencias históricas; devuelve conteos y ejemplos acotados.
- No modifica referencias ni saldos. Sin migración.


## v2.1.0-rc.6.3 — Login Recovery

- Menú de acciones conserva apertura durante desplazamientos y reposiciona el panel; regresión de archivado en Chromium.

- Orígenes loopback exactos compatibles con Compose; se conservan CSRF, límite de intentos y rechazo cross-site.
- Mensaje común para credenciales incorrectas; página de recuperación de acceso para bloqueos de origen/CSRF y límite de intentos.
- Prueba Chromium adaptada a las cantidades de la tabla compacta. Sin migración.


## v2.1.0-rc.6.2 — Product & Inventory Experience

- Productos sustituye el nombre visual Catálogo, conserva URL y API.
- Acciones compactas, menú secundario y consulta directa de inventario del modelo.
- Inventario en tabla por defecto, tarjetas opcionales y preferencia local de navegación.
- Inventario inicial opcional en el alta de producto, modelo o SKU, atómico y protegido por permisos.
- Sin migración. Galería adicional sigue siendo posterior al alta.


## v2.1.0-rc.6.1 — Filter Dialogs

- Buscador visible y botón Filtros en catálogo e inventario.
- Inventario con filtros combinados de existencias, estado, categoría y marca; orden y paginación en servidor, indicadores globales.
- Conserva tarjetas, modales, roles y registros históricos sin vínculo. Sin migración.


## v2.1.0-rc.6 — Advanced Catalog Management

- Filtros combinados, búsqueda global por producto y variante, orden estable y paginación en PostgreSQL.
- Vistas tarjetas y tabla, acciones compartidas y navegación con parámetros GET.
- Sin nueva migración ni cambios de operaciones comerciales.


## v2.1.0-rc.5 — Product Lifecycle

- Estados activo/archivado, filtros, reactivación, confirmación y notificaciones compartidas.
- Bloqueo de nuevas ventas y altas de inventario para productos archivados; cancelaciones y ajustes de conciliación permitidos.
- Migración aditiva 010, pruebas de permisos, transacciones y navegador.


## v2.1.0-rc.4.1 — UI Consistency

- Avisos de éxito, advertencia y error compartidos en modal, con fallback sin JS.
- Acciones de tarjetas de catálogo e inventario alineadas, iconos locales y acciones de baja diferenciadas.
- Editar inventario en modal, conserva validación de revisión y mensajes de conflicto.
- Sin nueva migración ni cambios de lógica transaccional.


## v2.1.0-rc.4 — Product Image Gallery

- Galería de hasta seis imágenes y miniaturas; alta individual y cambio de portada mediante modal.
- Migración aditiva 009; imágenes principales existentes intactas y protección de baja.
- Respaldo/verificación de galería, pruebas SQL, HTTP y navegador.


## v2.1.0-rc.3.1.1 — Inventory Modals

- Alta de inventario y movimientos en ventanas modales, sin cambiar la URL.
- Selectores de variantes funcionan en contenido dinámico; errores de alta permanecen visibles en el modal.
- Historial ampliado con desplazamiento horizontal; rutas directas y permisos conservados.
- Sin nueva migración.


## v2.1.0-rc.3.1 — Inventory & Sales Variants

- Inventario por SKU, transferencia inicial atómica desde saldo histórico, precio y costo por variante.
- Venta y cancelación conservan los identificadores y datos históricos.
- Protección de variantes vinculadas; migración aditiva 008 y pruebas de regresión.


## v2.1.0-rc.3+hotfix.2

- Formularios de variantes y clasificaciones usan operation; se conserva compatibilidad HTTP con action.
- Validación de SKU y código de barras en backend; diagnóstico de validez y solicitud en Chromium.
- Sin cambio de esquema ni datos.


## v2.1.0-rc.3+hotfix.1

- Variantes iniciales en el alta de modelo (hasta 10, opcionales), guardado atómico y acceso desde edición.
- Corrige la URL de envío de formularios modales cuyo campo action ocultaba la propiedad DOM.
- No cambia esquema 7 ni inventario.


## v2.1.0-rc.3 — Product Variants (catálogo)

- Variantes por producto con SKU, talla, color, código de barras opcional, CRUD y restricciones SQL.
- No cambia stock, ventas ni importación CSV de modelos. Integración de inventario por variante pendiente.


## v2.1.0-rc.2 — Categories & Brands

- Catálogos de categorías y marcas con altas, cambios y bajas protegidas.
- Migración 006 de etiquetas históricas, unicidad sin distinguir mayúsculas y FK.
- Selectores en formularios, validación de CSV y respaldo de clasificaciones.


## v2.1.0-rc.1.1 — Modales y carga masiva de catálogo

- Alta, edición y detalle en diálogos del catálogo; al guardar se refresca el mismo catálogo.
- Plantilla CSV UTF-8 y carga de imágenes asociadas; lote de 1–10 productos, sólo altas, rechazo total ante errores.
- Sin nueva migración. Pruebas de permisos, CSRF, duplicados y navegación.


## v2.1.0-rc.1 — Product Management: clasificación inicial

- Nombre comercial, categoría y marca opcionales; búsqueda por metadatos y código.
- Esquema 5 aditivo, conserva IDs, códigos y registros previos.
- Pruebas de migración, validación, edición, búsqueda y compatibilidad.
- Variantes, categorías/marcas administrables, galería y archivado pendientes.


## v2.0.1 — Correcciones de evaluación local

- Espaciado uniforme del resumen comercial.
- Confirmaciones integradas y avisos accesibles con estados diferenciados.
- Bloqueo transaccional de baja o cambio de código del catálogo asociado a inventario; validación de altas y cambios de código por HTTP. Conserva registros históricos y esquema 4.


## 2.0.0 — Consolidated Platform

- Consolida módulos comerciales, reportes y asistente local.
- Elimina recursos frontend obsoletos y documentos históricos del árbol actual, sin reescribir Git.
- CSP local estricta, favicon nuevo, respaldo y recuperación aislada, revisión de historial, documentación y pruebas adicionales.
- Esquema 4 y 42 rutas comerciales conservados. Sin nuevas dependencias de ejecución.
- Publicación y producción sujetas a revisión de derechos, datos, TLS y validación operacional.

## 1.9.0
Asistente local no generativo, modelos de media móvil, alertas y control de consultas.

## 1.8.0
Reportes filtrados, comparativos mensuales, Excel, CSV y vista de impresión PDF.

## 1.7.0
Precio/costo, mínimos, instantáneas de venta, movimientos y esquema 4.

## 1.6.0
Dashboard comercial y alertas.

## 1.5.0
Rediseño responsivo, temas claro/oscuro y pruebas Chromium.

## 1.4.0
Arquitectura modular y contratos de rutas.

## 1.3.2 / 1.3.1 / 1.3.0
Seguridad avanzada, sesiones persistentes y migración PostgreSQL.

## 1.2.1 / 1.2.0 / 1.1.0
Transacciones atómicas, permisos y limpieza del repositorio.
