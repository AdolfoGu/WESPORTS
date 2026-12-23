# Manual de usuario · WESPORTS 2.4.0

## Primer acceso
Seguir el README y la [guía de actualización POS](POS-RC9.md). Un operador habilita el registro temporalmente y asigna roles con la CLI. El rol consulta es inicial; puesto no otorga privilegios. Mantener contraseña de al menos 12 caracteres. Correo o contraseña incorrectos comparten el mismo mensaje. Si la sesión de acceso caduca, regresar al formulario. localhost:3000 y 127.0.0.1:3000 son los orígenes locales admitidos en la configuración Compose.

## Productos
1. En Productos, abrir Clasificaciones para administrar marcas y categorías.
2. Nuevo producto: registrar código único, descripción, nombre comercial opcional, clasificación e imagen JPEG/PNG de hasta 5 MiB. Agregar hasta diez variantes iniciales de forma opcional (SKU, talla, color y código de barras).
3. Si se tiene permiso de inventario, capturar cantidad, mínimo, precio y costo inicial por variante; usar el stock inicial del modelo solo si no hay variantes. Dejar campos vacíos si no se requiere inventario. El alta de datos se guarda en una transacción.
4. Consultar detalle y editar mediante los iconos. Ver inventario abre los registros del modelo. En Más acciones administrar variantes, imágenes, archivado o eliminación según permisos y vínculos. Galería admite hasta seis imágenes en total; las adicionales se agregan después del alta.
5. Buscar por código, nombre, SKU o atributos. Filtros abre categoría, marca, orden y tamaño de página. Estado Activos/Archivados/Todos y vistas Tarjetas/Tabla.
6. Archivar conserva existencias e historial; bloquea nuevas ventas y altas. Reactivar desde Archivados. No renombrar ni eliminar códigos con referencias comerciales. La carga masiva permite 1–10 altas por CSV UTF-8 y una imagen por fila, no modifica productos existentes ni añade variantes o stock.

## Inventario y ventas
1. Inventario utiliza tabla compacta por defecto, tarjetas opcionales. Buscar y filtrar por categoría, marca, estado, existencias, cantidad y paginación. Las métricas son globales; la lista puede estar filtrada.
2. Agregar inventario y Editar abren modales. Seleccionar modelo o variante. Si existe saldo histórico positivo del modelo, transferir unidades a SKU según corresponda, conservando costo. No duplicar existencias. Los ajustes de unidades quedan registrados.
3. Registrar venta: seleccionar registro disponible y cantidad, confirmar. El sistema valida revisión y descuenta unidades una vez. Cancelar una venta confirmada vinculada devuelve unidades una sola vez, conservando el historial. No borrar ventas.
4. Movimientos permite consultar historial según permisos. Las inconsistencias se diagnostican desde terminal administrativa con audit:integrity y plan:reconcile; no ejecutar una reparación sin respaldo y revisión del SKU. Ver [conciliación](PRODUCTOS-RC7.md).

## Otros módulos
- Pedidos/bitácora: registrar cliente, número y fecha, añadir modelos, tallas y cantidades; editar o consultar pedidos propios.
- Resumen: seleccionar 7, 30 o 90 días; consultar ventas propias, pedidos, modelos vendidos y stock compartido.
- Reportes: filtrar periodo, modelo y estado; descargar Excel/CSV o imprimir/guardar PDF. Movimientos solo con permiso.
- Asistente: seleccionar tema o escribir una consulta. No ejecuta acciones; revisar recomendaciones. Si faltan datos, no genera pronóstico.
- Perfil: actualizar datos con contraseña actual y elegir tema. La baja física permanece suspendida.

## Interpretación
Ingreso registrado no es factura ni cobro; utilidad bruta estimada no es ganancia neta. Canceladas excluidas de ingresos confirmados. Los reportes no inventan importes históricos. Pedidos y ventas se limitan al propietario incluso con rol admin. El inventario es compartido. Mantener exportaciones bajo acceso autorizado.

## v2.2.0-RC1 — Reservas manuales
Inventario muestra las unidades físicas, reservadas y disponibles. Desde Editar, capturar el **total** reservado deseado, no el incremento, y escribir un motivo. Para liberar todas, indicar cero. Solo se incrementan reservas en registros vinculados a productos activos; se pueden liberar reservas de archivados. La cantidad física debe ser suficiente y el formulario usa la revisión vigente. El historial de reservas está disponible en Editar. La venta ordinaria solo usa disponibilidad; no consume apartados. No existe todavía vínculo con clientes o pedidos ni fecha de vencimiento. No se debe liberar una reserva ajena para vender sin confirmar la operación comercial.

## v2.2.0-RC6 — Gestión unificada de pedidos
En Pedidos, pulsa Gestionar pedido. Agrega productos buscando un SKU, modelo, talla o color; selecciona la variante real y captura cantidad solicitada una sola vez. Dentro de su partida, indica el total de unidades a reservar (cero libera). No modifica el físico ni registra venta. El avance de reserva sólo cuenta unidades reservadas y asignadas a una partida. En Reservas pendientes de asignación, utiliza Vincular reserva a producto para relacionar unidades previamente apartadas con una partida verificable, o Liberar reserva sin asignar con confirmación. Vincular no cambia el inventario; liberar incrementa el disponible. No supongas equivalencia de tallas. Edita descripción/cantidad y confirma cualquier liberación necesaria; para sustituir SKU, elimina y agrega la partida correcta. Cambia a En preparación sólo con cobertura completa y sin apartados pendientes; marca Listo para entregar cuando la mercancía esté preparada. Conserva las unidades reservadas y no registra venta; vuelve a En preparación y luego a Pendiente para editar. Cancelar libera todas las reservas propias y conserva partidas e historial. El pedido cancelado no puede reabrirse ni borrarse. La venta ordinaria no consume las reservas de pedidos. Consulta el historial plegable y la guía PEDIDOS-RC6.md. Los apartados de versiones anteriores describen su comportamiento histórico.

## v2.3.0 — Punto de venta

1. Con rol ventas o admin, abre Caja y registra el fondo inicial real. El cobro POS requiere una sesión abierta en esquema 21.
2. En Punto de venta, busca o escanea el SKU/código de barras; ajusta cantidades y revisa disponibilidad y total. Las reservas no se consumen automáticamente. El administrador puede aplicar descuento manual con motivo.
3. Registra los importes recibidos en efectivo, tarjeta o transferencia. Revisa el cambio y confirma una sola vez; el servidor revalida inventario y promociones. Si cambian las condiciones, recarga antes de cobrar. No se procesan pagos externos.
4. Conserva el comprobante de operación y usa Imprimir ticket para impresión o PDF del navegador. Es un comprobante interno, no CFDI.
5. En Promociones (admin), configura objetivo, tipo, vigencia y prioridad. NxM, cada N y volumen se aplican por SKU, sin mezclar artículos ni acumular reglas. Si hay descuento manual autorizado, sustituye las promociones automáticas.
6. En Caja, registra entradas y retiros con motivo. Al cierre captura efectivo contado y justifica diferencias. Tarjeta y transferencia no suman al efectivo; los abonos en efectivo sí.
7. Desde el comprobante propio, registra devolución integral sólo tras recibir todas las unidades y confirmar los importes reembolsados. Requiere caja abierta. Las unidades gratuitas también se restituyen. No hay devolución parcial.
8. En Clientes y créditos (admin), administra tus clientes y su límite. En el POS selecciona cliente y monto a crédito; cobra el resto con los métodos de pago. Registra abonos por operación en Clientes. No hay intereses ni cargos automáticos. Una venta a crédito con abonos no admite devolución automática; requiere conciliación. Mantén los datos y respaldos bajo acceso autorizado.

## Experience Edition

En el POS, F2 enfoca la captura del código, F4 la búsqueda y F8 el campo de efectivo cuando está disponible. La barra de importe permite llegar al carrito y al pago; no confirma ventas. Los atajos no sustituyen la revisión de importes ni las confirmaciones existentes. Los controles también están disponibles mediante puntero y toque.
