# RC7.0 — Diagnóstico de integridad (primera etapa)
Versión preliminar; no hay nueva migración. Requiere esquema 10. Tras validar CI y actualizar la rama, ejecutar desde PowerShell:

~~~powershell
docker compose -p wesports-pg exec -T app npm run --silent audit:integrity
~~~

El comando es de administración local; no se expone como ruta web. La consulta utiliza una instantánea PostgreSQL REPEATABLE READ READ ONLY. Devuelve conteo y hasta 20 ejemplos (ID y código comercial) por tipo de hallazgo. Puede haber varios hallazgos sobre el mismo registro; la suma no es una cantidad de productos únicos. Los avisos no demuestran corrupción: por ejemplo, saldo histórico sin asignar, pedidos sin catálogo, ventas migradas o movimientos de ventas anteriores a la introducción del historial. Los errores críticos requieren revisión antes de cualquier reparación. Código de salida 0: completó sin hallazgos críticos (puede tener avisos); 2: hallazgos críticos; 1: diagnóstico fallido. No cambia datos ni reconstruye stock. No compartir informes fuera del equipo autorizado.

Esta entrega no es una conciliación completa: no cambia claves, no asigna variantes automáticamente, no añade claves foráneas para los registros históricos ni impide todavía nuevas colisiones de códigos. Las reparaciones y restricciones se decidirán a partir de los datos revisados y un respaldo. La verificación de archivos de imágenes sigue a cargo del verificador de respaldo separado.

## RC7.1 — Plan de conciliación

Ejecutar `docker compose -p wesports-pg exec -T app npm run --silent plan:reconcile`. Genera diagnóstico y acciones sugeridas en la misma instantánea de solo lectura. `skuReview` separa candidatos por coincidencia exacta de SKU de los que requieren revisión manual; hasta 50 ejemplos por grupo y conteo total. Los bloqueos incluyen diferencias de mayúsculas, producto archivado, colisión de código, variante ocupada, saldo sin asignar, ventas/pedidos/movimientos comerciales previos, cadena o saldo incongruente y revisión agotada. La puerta `repairGate` bloquea cualquier reparación ante hallazgos críticos; aun sin ellos exige confirmación manual. Un candidato no equivale a autorización para vincular. No incluye costos ni credenciales; los códigos e identificadores son información comercial. No acepta argumentos de aplicación ni ejecuta mutaciones. La futura vinculación explícita debe validar nuevamente los datos, registrar auditoría y contar con respaldo. Sin nueva migración.

## RC7.2 — Vinculación explícita

Respaldar y programar una ventana sin usuarios activos. Ejecutar `plan:reconcile` nuevamente. Solo considerar `candidate` con `repairGate=requires_manual_confirmation`. Comprobar físicamente la identidad del producto y SKU. El token de confirmación vincula el estado observado de cada candidato (incluidos precios y atributos, no se publican costos en el plan). No es una credencial. Desde una terminal Docker de administración autorizada:

~~~powershell
docker compose -p wesports-pg exec -T app npm run --silent reconcile:sku -- STOCK_ID VARIANT_ID ADMIN_ID TOKEN CONFIRMAR
~~~

Sustituir los cuatro valores por los reales del informe y el ID del administrador responsable. El operador local con acceso Docker tiene privilegios operativos; el ID de administrador es atribución de auditoría, no prueba de identidad. No hay ruta web. El comando reevalúa el plan y los hallazgos críticos, bloquea escrituras concurrentes en tablas comerciales durante la transacción, aplica un único vínculo, conserva cantidad/costo/precio y agrega un movimiento de ajuste de cero unidades con el ID del administrador. Incrementa la revisión del stock, invalidando formularios antiguos. Si hay conflicto o timeout, no se confirma la transacción; generar un plan nuevo. No se permite repetir un vínculo ni aplicar en lote. Tras aplicar, repetir `audit:integrity` y revisar el inventario. No modificar movimientos anteriores ni deshacer por SQL manual. No se incluyen restricciones nuevas globales para códigos históricos o conciliación de pedidos; las FK existentes siguen aplicándose. Sin nueva migración.

## RC7.3 — Protección de identidad

Los escritores normales de productos y variantes serializan altas, cambios de código y bajas mediante un bloqueo transaccional compartido por el módulo. No se admiten nuevos códigos de producto duplicados sin distinguir mayúsculas, ni colisiones entre códigos de producto y SKU, incluso si el producto está archivado. El código de un producto con inventario o historial de pedidos/ventas no se cambia ni se elimina; archivar sigue disponible. Una variante con inventario asociado o inventario histórico coincidente no se edita ni elimina; si tiene historial comercial no se permite cambiar SKU ni eliminar. Los pedidos rechazan códigos ambiguos o productos archivados incluso si se envía un SKU; los códigos históricos desconocidos continúan permitidos por compatibilidad. CSV rechaza duplicados dentro del lote y revierte todo ante conflicto. Las colisiones preexistentes siguen apareciendo en auditoría y no se renombran automáticamente. La protección de identidad es de aplicación, no una nueva restricción PostgreSQL entre tablas: SQL administrativo directo e importación Mongo histórica quedan fuera de esta garantía. Se conservan FK de variantes/inventario del esquema 8 y demás restricciones actuales. No se agregan FK a pedidos históricos ni se cambia el esquema 10. La recomendación sigue siendo respaldar y ejecutar plan:reconcile antes de cualquier reparación. No se cambian cantidades ni importes.

## v2.1.0 consolidada
Estas instrucciones de diagnóstico, plan y vinculación siguen vigentes sin migración adicional. Los apartados RC describen la evolución histórica. Consultar PRODUCTOS-STABLE.md para instalación, aceptación y límites actuales.
