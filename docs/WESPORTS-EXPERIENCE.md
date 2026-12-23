# WESPORTS EXPERIENCE · propuesta 2.4.0

La revisión parte de main e2cf49d, con el mismo contenido que dc27915 de v2.3.0. Se inspeccionaron vistas EJS, scripts y estilos y se capturó la aplicación antes de intervenirla. La muestra usa un administrador, ocho productos sintéticos, archivos de foto ausentes y caja inicialmente cerrada en PostgreSQL aislado. Los resultados miden posiciones de pantalla, no tiempos de usuarios reales.

## Auditoría y prioridad

Alta indica fricción en una operación frecuente, media afecta orientación o lectura y baja corresponde a consistencia. No se confirmó un bloqueo crítico. El esfuerzo relativo considera una corrección localizada como bajo y cambios en varios componentes como medio. Las consecuencias son hipótesis de uso basadas en lo observado.

|Módulo|Hallazgo en v2.3.0|Impacto probable|Severidad|Intervención|Esfuerzo|
|---|---|---|---|---|---|
|POS móvil|A 390 px el carrito comenzaba en y=2803 y el importe en 3344|Hay que recorrer el catálogo para revisar el total|Alta|Barra con importe y salto al carrito o al pago disponible|Medio|
|POS con teclado|El escáner se reenfocaba tras la lectura pero faltaban accesos para alternar búsqueda y cobro|Interrumpe la captura en serie|Alta|F2, F4 y F8 con foco visible, sin enviar formularios|Medio|
|Productos|Una ruta sin archivo dejaba el icono de imagen rota en la tarjeta|Dificulta distinguir una foto pendiente|Media|Texto Sin foto y espacio reservado en tarjeta y tabla|Bajo|
|Inventario|El mismo fallo afectaba miniaturas junto al SKU|Lectura irregular entre filas|Media|Alternativa compartida, cifras tabulares y estados sin cortes de palabra|Bajo|
|Resumen|Con menú móvil cerrado había que abrirlo para ir al POS|Paso repetido al iniciar la jornada|Media|Venta y caja en un toque para roles autorizados|Bajo|
|Clientes y créditos|El alta apilaba campos antes del directorio en escritorio|Más desplazamiento para buscar saldos|Media|Cuadrícula adaptable y etiquetas visibles|Bajo|
|Pedidos y reservas|Sin pedidos, el listado y su buscador compartían el peso visual de la acción de alta|Más difícil encontrar el siguiente paso|Media|Estado vacío atenuado, alta primaria y foco común|Bajo|
|Caja|El campo de fondo inicial ocupaba el ancho del panel|El botón de apertura quedaba separado del importe|Media|Ancho acotado y controles en línea si caben|Bajo|
|Ventas y devoluciones|Historial, catálogo y cuenta estaban bajo una sola agrupación|Más exploración para volver a una venta|Media|Agrupar ventas y conservar el enlace al historial del POS|Bajo|
|Reportes|Los indicadores de periodo tenían igual énfasis y se repetían columnas numéricas|Cuesta ubicar la primera cifra y comparar filas|Media|Primer indicador destacado, encabezados y números tabulares|Bajo|
|Promociones|El encabezado mostraba RC4.3, clientes mostraba RC8|Distracción al cambiar de módulo|Baja|Retirar versiones internas de los encabezados del POS y del editor|Bajo|
|Asistente|El acceso aparecía en la lista continua de operaciones|Cuesta localizar la consulta al terminar un reporte|Baja|Agrupación junto a reportes y estilo común de consulta|Bajo|
|Acceso y perfil|El acceso se presenta fuera de la estructura interna de navegación|Menor continuidad al entrar y cambiar el tema|Baja|Marca, campos, botones y foco compartidos|Bajo|

## Reglas de diseño para nuevas vistas

- Usar los parciales start, end y action-icon. Incluir un h1, la acción dominante y las secundarias con la clase secondary. Los vínculos de operación respetan los permisos de la ruta. Mantener el enlace de salto y aria-current.
- Los tokens de pantalla de wesports.css usan fondo #F4F6FA y superficie blanca, texto #13233B y primario #164CC4. En oscuro se usan #0D1523, #162237, #F1F5FF y #94BFFF. La navegación azul marino usa acento #5DE4CA. Combinar success, warn y danger con sus fondos y texto explícito. Conservar las preferencias actuales.
- Fuente local system-ui, títulos de 1.55 a 2 rem, cantidades con cifras tabulares. Base de 4 px, separación de 16, radios de 8 y 12, botones principales de 44. Iconos de búsqueda, acción, navegación y métrica de 16, 18, 20 y 22 px. Sombras discretas para paneles y elevación mayor en diálogos.
- Reutilizar page-head, panel, stats, metric, field, listing-controls, table-wrap, tag y empty. Mantener buscador y filtros alineados, desplazamiento de tablas dentro de su contenedor, controles de página distinguibles y estado actual marcado. Dar nombre accesible a toda acción de icono. Las ayudas emergentes solo complementan etiquetas, deben funcionar por foco y puntero.
- Conservar confirm-dialog y notification-dialog, enfocar cancelar y devolver el foco al cerrar. En formularios asíncronos mostrar el estado de carga y el error existente, evitar envíos repetidos. Foco de 3 px. Transición de 140 ms desactivable con movimiento reducido.
- Revisar la barra lateral desde 791 px, su versión compacta hasta 1100 y el menú móvil por debajo de 791. Ocultar leyendas de teclas hasta 950 y reorganizar el POS hasta 700. Por debajo de 461 px de alto dejar la barra en el flujo. Excluirla de impresión.
- No duplicar operaciones financieras. Mostrar el importe estimado o parcial del servidor y, si existe cotización, reflejar el texto de pos-net-total. F2 enfoca el código, F4 la búsqueda y F8 efectivo cuando está disponible. Enter sigue agregando desde el escáner. Los atajos respetan diálogos y teclas modificadoras. Conservar enlaces táctiles si el equipo intercepta teclas de función.

## Verificación y límites

A 390 × 844, el inicio del escáner pasó de 383 a 183 px y el primer producto de 793 a 538. El resumen empieza en 298 px. A 1440 × 900, el importe del carrito pasó de 923 a 772 px y el resumen comienza en 300. La barra de acceso no sustituye el detalle ni confirma el pago.

Se probaron ambos temas a 1920, 1440, 1280, 1024, 768, 390 y 360 px en doce rutas, sin exceso horizontal del documento en las 168 combinaciones de cada versión. Se revisaron además alineación del buscador y filtros, dimensiones de iconos y posición de inventario a 1366 y 360. El acceso se capturó por separado.

La prueba con Chromium abrió caja, escaneó por teclado, aplicó 10 % a 249 MXN, recibió 300, verificó 224.10 a pagar y 75.90 de cambio, canceló el diálogo, confirmó y abrió el comprobante. Se comprobó el menú con Escape. La suite npm test pasó 151 pruebas con Node 22 y PostgreSQL 17. El recorrido específico se ejecutó por separado del guion Docker. Se añadieron aserciones sin quitar las existentes en scripts/browser-smoke.js.

Antes de aceptar, ejecutar en Windows con Docker y Git Bash el validador completo. Quedan pendientes el recorrido completo de Compose, impresora y lector físicos, lector de pantalla, y comprobación de contraste y ampliación con datos de producción anonimizados. Los módulos secundarios reciben mejoras compartidas. La matriz no certifica cada estado, rol o subvista ni conformidad WCAG integral.

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File ./scripts/validar-entrega-pos.ps1
```

Para revertir, deshacer primero pruebas y documentación, después la interacción de POS y finalmente los estilos y navegación. No se requiere migración ni restaurar datos.
