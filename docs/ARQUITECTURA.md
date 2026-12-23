# Arquitectura de ProyectWESPORTS v1.4.0

## Alcance y límites

Refactorización incremental sobre v1.3.2. No cambia el motor, el esquema 3, los permisos, las rutas públicas, las plantillas EJS ni el almacenamiento de archivos. No implica certificación de producción. Se conservan las interfaces CommonJS y la entrada npm start.

## Flujo

HTTP → app.js (origen, límites, sesión, Passport, CSRF) → routes/ (guardas y contrato HTTP) → controllers/ → services/ o repositories/ → PostgreSQL.

- auth: inicio/registro/cierre de sesión y perfil.
- catalog: catálogo, metadatos y archivos autorizados.
- inventory: CRUD y revisión de existencias.
- sales: venta, idempotencia, restitución y consulta.
- orders: pedidos y detalle de playeras con comprobación de propietario.

Los controladores pueden usar repositorios para CRUD simple; las reglas de negocio transaccionales viven en services. Las consultas de negocio se concentran en repositories. Las operaciones de infraestructura (sesiones, limitación y CLI de importación) mantienen sus propias consultas, separadas del dominio. No introducir SQL en controladores ni reglas comerciales en rutas.

## Contratos de seguridad y consistencia

Mantener el orden global de middleware en app.js. Las rutas con escritura requieren la guarda correspondiente y CSRF; la carga multipart aplica CSRF después del parser limitado y antes de escribir archivos. No usar puesto para autorizar. Las consultas por propietario deben incluir user_id aun para admin. No rehabilitar la baja física de usuarios.

En ventas, el servicio abre la transacción y pasa el mismo cliente reservado a cada consulta de stock-transactions.js. Mantener la clave idempotente, bloqueos por fila, orden de adquisición y restricciones PostgreSQL. No ejecutar operaciones relacionadas mediante el pool general dentro de una transacción. Los servicios devuelven errores de negocio tipados; el middleware HTTP traduce los códigos sin filtrar detalles internos.

## Cómo extender un módulo

1. Identificar el contrato HTTP y las reglas actuales. Si se añade una ruta, actualizar conscientemente el contrato y las pruebas.
2. Añadir validadores y repositorios parametrizados; no interpolar entradas.
3. Implementar reglas en el servicio cuando intervengan varios cambios o transacciones. Mantener autorización de propietario.
4. El controlador transforma entradas y resultados; la ruta declara middleware y controlador.
5. Agregar pruebas positivas, negativas y concurrencia donde aplique. No usar datos reales.
6. Ejecutar npm test y comprobar las cuatro tareas CI (tests, compose, audit, security). No fusionar con errores pendientes.

## Compatibilidad

test/fixtures/routes-v1.3.2.json registra los 37 contratos y guardas del router anterior. test/architecture.test.js contrasta el router ejecutable, las declaraciones y las fachadas. Las pruebas HTTP y transaccionales siguen usando PostgreSQL desechable. Las pruebas de sintaxis y de EJS no sustituyen una validación visual.

Desde v1.3.2 no se añade migración ni se cambia el puerto 3000. Para volver a v1.3.2, usar el código anterior con el mismo esquema 3 y configuración; realizar respaldo previo. No usar versiones MongoDB contra datos PostgreSQL. Mantener el proyecto privado.

## Actualización de arquitectura v2.1.0

Esquema 10; migraciones 005–010 amplían metadatos, clasificaciones, variantes, inventario por SKU, galería y ciclo de vida. El repositorio product-identity coordina las escrituras normales mediante bloqueo transaccional antes de filas; no constituye FK global para SQL directo. inventory y catalog ofrecen consultas paginadas de lectura consistente. integrity y reconciliation soportan diagnóstico y conciliación explícita en CLI, sin rutas web administrativas. Mantener el orden de bloqueos y las comprobaciones de concurrencia; no aplicar reparaciones de datos sin evidencia. Las versiones RC anteriores siguen documentadas como historial. Para actualización y rollback consultar PRODUCTOS-STABLE.md.
