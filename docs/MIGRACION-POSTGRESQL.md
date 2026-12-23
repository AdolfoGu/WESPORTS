# Migración de MongoDB a PostgreSQL

La aplicación v1.3.0 ya no necesita MongoDB. La rama modernizacion/transacciones-atomicas conserva la implementación MongoDB v1.2.1 validada. El cambio de motor **no implica que los datos históricos estén migrados**.

## Preparación y reconciliación

1. Inventariar la base original, colecciones reales, cantidad de registros, formatos de identificadores, nombres de campos, roles, hashes y ubicaciones de imágenes. No ejecutar una migración sobre producción sin autorización.
2. Detener escrituras durante la exportación o usar una copia consistente. Crear mongodump de la base y copia de imágenes, verificar la restauración en un ambiente aislado. Guardar hashes y conteos; no subir exportaciones a GitHub.
3. Crear PostgreSQL en el proyecto independiente wesports-pg, con volúmenes nuevos. No montar archivos de datos de MongoDB en PostgreSQL.
4. Exportar cada colección como JSON, conservando _id y referencias. Confirmar nombres reales (habitualmente users, products, tshirts, images, inventarios y ventas); los nombres históricos pueden variar.
5. Verificar duplicados, huérfanos, valores nulos, cantidades fraccionarias y hashes no reconocidos. Conciliar problemas explícitamente antes de importar. No inventar relaciones ni regenerar contraseñas.

| MongoDB | PostgreSQL | Correspondencia |
|---|---|---|
| users | users | _id → id; password → password_hash; rol válido o consulta |
| products | orders | _id → id; Nombre, Cliente, Pedido, Fecha, Usuario → nombre, cliente, pedido, fecha, user_id |
| tshirts | order_items | Usuario y bitacora → user_id y order_id; cantidades enteras positivas |
| images | catalog | metadatos de imagen y fecha; copiar archivos por separado |
| inventarios | inventory | codigo, descripcion, cantidad; stockRevision → stock_revision |
| ventas | sales | CantidadV, Modelo, Fecha, Usuario → cantidad, modelo, fecha, user_id; inventoryId y estado sólo si verificables |

No deducir referencias de ventas antiguas a partir de códigos coincidentes. Una venta sin vínculo de inventario verificable se conserva con status=legacy, sin devolución automática. Si los datos provienen de v1.2.1, conservar estados, fechas y vínculos reales; no volver a descontar el inventario al importar ventas ya registradas.

## Carga y verificación

La herramienta offline src/cli/import-mongo.js admite seis archivos JSON de tipo arreglo, llamados users.json, images.json, inventarios.json, products.json, tshirts.json y ventas.json. Se aceptan identificadores ObjectId de Extended JSON y fechas/números en formatos compatibles. Los nombres de colecciones de origen deben confirmarse; nombrar las exportaciones según este contrato. No se admite BSON directo.

Con PostgreSQL iniciado, la aplicación detenida y una carpeta absoluta que contenga exclusivamente copias de exportaciones (legibles para el usuario del contenedor), ejecutar primero la simulación:

~~~sh
docker compose -p wesports-pg stop app
docker compose -p wesports-pg run --rm --no-deps -v "/ruta/absoluta/exportaciones:/migration:ro" app node src/cli/import-mongo.js --from /migration
~~~

Sustituir la ruta por la real. La simulación realiza las inserciones dentro de una transacción y revierte al final; si alguna restricción falla, revierte todo e indica colección e índice de registro sin mostrar datos. No se vuelven a descontar existencias al importar ventas. La herramienta rechaza destinos que ya tengan filas.

Solo después de verificar los conteos de la simulación, respaldos y conciliación, repetir con --apply:

~~~sh
docker compose -p wesports-pg run --rm --no-deps -v "/ruta/absoluta/exportaciones:/migration:ro" app node src/cli/import-mongo.js --from /migration --apply
~~~

Se conserva el ID y el hash bcrypt reconocido (coste 4–16); el correo se normaliza a minúsculas y los roles no reconocidos se asignan a consulta. No se convierten hashes desconocidos ni se reparan documentos arbitrariamente. Los códigos, vínculos, estados y cantidades deben cumplir el esquema; una venta con estado y vínculo contradictorios se rechaza. Los metadatos de imágenes sólo admiten las rutas JPEG/PNG compatibles de hasta 5 MiB; los archivos binarios se respaldan, verifican y copian por separado. Si hay datos fuera de estos contratos, conservar la exportación intacta y preparar una copia corregida con evidencia.

Validar conteos y referencias por tabla, totales de inventario y ventas por estado, propiedad de pedidos, autenticación de cuentas de prueba y roles, imágenes y pruebas de venta/cancelación. Copiar imágenes a pg_uploads sin ejecutar archivos ni confiar en rutas no verificadas. Mantener secretos fuera de logs.

## Rollback

Conservar código y volúmenes MongoDB por separado. Si falla la carga o reconciliación, detener la candidata PostgreSQL y volver a la versión MongoDB compatible con el volumen correspondiente. No borrar los volúmenes originales ni mezclar datos de ambas aplicaciones. Las nuevas operaciones aceptadas en PostgreSQL requieren una conciliación inversa antes de regresar a MongoDB; no cambiar de base de forma automática.
