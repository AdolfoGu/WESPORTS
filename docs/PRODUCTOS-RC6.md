# RC6 — Administración avanzada de catálogo
Requiere esquema 10 de RC5. No hay migración adicional. Desde PowerShell:

~~~powershell
git fetch origin
git switch modernizacion/v2.1.0-productos-rc6
git pull
docker compose -p wesports-pg up -d --build --wait
~~~

Catálogo: combinar estado, categoría, marca y búsqueda; pulsar Aplicar filtros (o Enter). Busca en todos los productos, descripción, código, nombre, categoría, marca, SKU, talla, color y código de barras; coincidencia literal parcial sin distinguir mayúsculas y los acentos españoles habituales. Orden por código ascendente/descendente, nombre o fecha de alta. 12/24/48 por página (12 por defecto), primera/anterior/siguiente/última; número fuera de rango ajustado a la última página. Vista Tarjetas o Tabla; los enlaces de navegación conservan los filtros y la vista en la URL, y las operaciones modales recargan esa URL. Los POST independientes de archivado/reactivación/eliminación mantienen sus redirecciones anteriores. No hay almacenamiento de preferencias de vista fuera de la URL. Los formularios de inventario y pedidos, reportes y resto de módulos conservan sus consultas. La búsqueda de subcadenas usa consultas parametrizadas y puede escanear registros; no se añaden índices de texto ni extensiones. Para revertir, regresar a RC5 y reconstruir, sin cambios de esquema.

## RC6.1 — Filtros en modal
Buscador y botón Buscar siempre visibles; pulsar Filtros para cambiar categoría, marca, orden o tamaño. El contador refleja filtros aplicados; Cancelar, Escape o cerrar descartan cambios sin aplicar. Inventario incluye stock disponible (por encima del mínimo), bajo (positivo hasta mínimo), agotado, estado de producto y registros sin vínculo al catálogo. Muestra 12/24/48 registros por página, con métricas globales independientes del filtro. Conserva tarjetas en inventario y ambas vistas en catálogo. No modifica transacciones ni esquema. Actualizar con git pull en la rama RC6 y reconstruir Compose. Sin JavaScript el formulario avanzado queda visible.

## RC6.2 — Product & Inventory Experience
Productos conserva /catalogo. Ambas vistas usan iconos de detalle, edición, inventario y menú Más acciones. Inventario usa tabla por defecto; Tarjetas está disponible. La selección explícita se recuerda localmente al navegar desde la barra lateral (no se sincroniza entre dispositivos). El vínculo Ver inventario filtra exactamente el código del producto; Agregar inventario preselecciona el modelo. En Nuevo producto, la imagen principal, variantes y stock inicial opcional se guardan en una sola transacción de base de datos. El alta con variantes permite indicar cantidades, mínimos, precios y costos por SKU; sin variantes, se puede usar la sección de inventario inicial del modelo. No mezclar saldos iniciales por modelo y SKU. No se reasigna stock histórico ni se permite crear stock inicial sobre un código que ya tiene inventario. Sólo usuarios con inventory:write pueden registrar stock inicial. Se conserva la galería de imágenes adicionales después de registrar el producto; no se implementó todavía carga múltiple en el alta. Los archivos de imagen se limpian ante rollback según la lógica previa. Sin migración. Actualizar con git pull en la rama RC6 y reconstruir Compose.
