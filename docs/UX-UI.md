# WeSports v1.5.0 · Interfaz administrativa

## Dirección visual
Panel administrativo sobrio, azul marino y acentos azules; superficies claras u oscuras, tipografía del sistema y jerarquía de títulos. Se utiliza un monograma W y el nombre WeSports; los archivos históricos de marca no se borran. MagicPath contiene wireframes de inventario de escritorio y móvil con datos de ejemplo. El flujo Product Design completo no está disponible en chat; no se declara auditoría visual integral.

## Componentes
- Layout EJS compartido (partials/start.ejs y end.ejs), navegación con aria-current, etiqueta de rol, cierre de sesión POST.
- CSS local en wesports.css y JS local en wesports.js. Sin fuentes, scripts ni hojas CSS externas en las vistas nuevas. Tema guardado en localStorage sólo como preferencia de presentación. No guardar sesión ni datos comerciales en localStorage.
- Búsqueda local sobre registros renderizados (no es paginación ni búsqueda del servidor). Inventario muestra modelos y agotados, no agrega indicadores financieros ficticios.
- Formularios con etiquetas, foco visible, validación HTML y confirmaciones de borrado/cancelación. El servidor mantiene autorización, propiedad, CSRF, límites y transacciones; el HTML no sustituye seguridad.
- Tarjetas de inventario sin imagen tienen marcador explícito; los modelos agotados no ofrecen registro de venta. El histórico de ventas muestra estado y sólo cancela registros vinculados confirmados.
- Se conserva el selector histórico de tallas CH, MD, GD, XL; al editar se conserva cualquier valor histórico actual. Se evita enviar controles duplicados con el mismo nombre.

## Pruebas y alcance
Las 18 vistas se renderizan en pruebas con datos sintéticos y se comprueban los contratos de formularios, escapes, acciones por rol y estados vacíos. Las pruebas HTTP existentes y el contrato de 37 rutas no se eliminan. El paso Chromium de CI comprueba navegación, formularios comerciales, filtros, confirmaciones, tema, dimensiones móviles y errores observados de CSP, y guarda capturas de laboratorio. No equivale a certificación WCAG ni auditoría visual humana completa. Los recursos frontend históricos permanecen en el árbol para compatibilidad histórica y requieren revisión separada.

## Actualización
Desde v1.4.0 no hay migración de base ni cambio de configuración. Respaldar, actualizar código y reconstruir el contenedor con los mismos volúmenes y secretos. No borrar datos. Las versiones v1.4.0 y v1.5.0 usan esquema 3. No desplegar públicamente sin cerrar las puertas de producción existentes.
