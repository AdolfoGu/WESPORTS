# Reportes y analítica v1.8.0

## Uso
Desde el menú Reportes, elegir Mis ventas o Movimientos (admin y almacén). Seleccionar fechas inclusivas, código exacto opcional y, para ventas, estado confirmado/cancelado/todos. Por defecto últimos 30 días, hora de Ciudad de México. El intervalo máximo es 366 días y hasta 5,000 registros; si se supera, se rechaza la consulta con instrucción de reducir el intervalo o el modelo, sin totals truncados. La pantalla muestra hasta 100 filas por tabla con aviso, los archivos y vista imprimible contienen el conjunto completo aceptado.

## Definiciones
Ventas propias, incluso para administrador. Registro original, estado actual; las canceladas se muestran como detalle y conteo, no suman ingreso, unidades ni utilidad confirmados. Las ventas legacy sin fecha verificable se excluyen. Comparación mensual de unidades, operaciones e importes; meses inicial y final pueden ser parciales. Rentabilidad por modelo en admin: precio menos costo estimado histórico, sólo con ambos datos; ingreso parcial cuando hay precios faltantes. No confundir ingreso registrado con cobro o facturación ni utilidad bruta con utilidad neta. El detalle de costo y la utilidad bruta sólo se devuelven al admin. La cobertura muestra ventas con precio y ventas con precio y costo. Los agregados usan BigInt y los valores desconocidos se distinguen del cero.

Movimientos: fecha, modelo, tipo, antes/después, diferencia y motivo. Entradas/salidas incluyen altas, bajas, ajustes, ventas y cancelaciones. Saldo de migración se cuenta aparte, no es movimiento pasado. Sólo admin/almacén; no se devuelven IDs de actor o venta. El historial se consulta desde su incorporación en v1.7.0, no se reconstruyen operaciones anteriores.

## Exportación
- XLSX real, ZIP/OOXML sin macros, fórmulas, vínculos externos ni librerías de ejecución adicionales. Ventas: Resumen, Mensual, Por modelo y Ventas. Movimientos: Resumen y Movimientos. Valores de usuario en celdas de texto, columnas numéricas conocidas en celdas numéricas cuando caben en 15 dígitos; cifras mayores en texto exacto. Importes en MXN; desconocido como Sin registrar. Es un exportador acotado a estas tablas, no una biblioteca genérica de Excel.
- CSV con BOM UTF-8, comas, comillas escapadas y prefijo de texto para celdas con riesgo de interpretación de fórmula. Contiene el detalle completo filtrado, no las hojas de resumen.
- Versión para PDF: abre una vista completa con CSS de impresión A4 horizontal, sin navegación y con encabezados de tabla repetibles. Botón Imprimir / Guardar PDF abre el diálogo local del navegador; no hay endpoint de PDF binario ni servicio externo. Chromium genera un PDF sintético durante CI.
- Descargas privadas, sujetas al mismo control de sesión y alcance de datos. No compartir archivos con usuarios no autorizados. No hay envío automático ni almacenamiento de exportaciones en el servidor. Cada descarga consulta el estado actual; cambios concurrentes pueden variar entre solicitudes.

## Validación y límites
Pruebas con PostgreSQL desechable, aislamiento, fechas, cobertura, precisión, límites, CSV y estructura ZIP/XML. Chromium descarga archivos y genera PDF con datos sintéticos. No se ha probado con una instalación de Microsoft Excel de escritorio ni certificado rendimiento o accesibilidad. Sin nuevas dependencias de ejecución, sin migración desde esquema 4. Pendiente paginación real, índices/rendimiento con datos representativos, reportes programados, cuentas por cobrar, impuestos, costos contables y controles de producción.
