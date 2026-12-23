# WESPORTS v2.1.0 — Product Management

## Alcance
Consolidación RC1–RC7.3 para evaluación local. Esquema 10, Node.js 22, PostgreSQL 17, Docker Compose. No agrega migración, dependencias, rutas ni cambios a la lógica comercial respecto de RC7.3.

## Actualizar desde RC7.3
Antes de cambiar versión, guardar un respaldo offline según [RESPALDO.md](RESPALDO.md), conservar .env y volúmenes. En PowerShell desde el repositorio, para validar la rama candidata:

~~~powershell
git fetch origin
git switch modernizacion/v2.1.0-stable
git pull --ff-only
docker compose -p wesports-pg up -d --build --wait
Invoke-RestMethod http://localhost:3000/healthz
docker compose -p wesports-pg exec -T app npm run --silent audit:integrity
~~~

Comprobar versión 2.1.0 en pie de página. No ejecutar migraciones ya aplicadas ni borrar volúmenes. Si se proviene de esquema anterior a 10, primero respaldar con la versión correspondiente y aplicar solo migraciones faltantes en orden (README), como propietario. Para instalación nueva, Compose inicializa el esquema automáticamente. Si la auditoría devuelve 2 hay hallazgos críticos: investigar sin ejecutar reparaciones; 1 indica fallo de auditoría. El código de salida 0 no elimina la necesidad de revisar advertencias históricas.

## Puerta de aceptación
- CI del commit exacto: tests PostgreSQL/HTTP, auditoría de dependencias, SAST/secretos y Compose (Chromium, cuenta limitada, exportación Excel, respaldo y restauración aislada).
- Prueba local: iniciar sesión correctamente, comprobar aviso con credenciales inválidas, registrar producto con variante y stock inicial de prueba, consultar inventario, transferir stock cuando corresponda, comprobar que venta y cancelación conservan saldo, confirmar archivado/reactivación y validación de códigos.
- Revisar filtros, paginación, modales, tabla/tarjetas y tema claro/oscuro.
- Ejecutar auditoría y revisar advertencias; confirmar que usuarios, imágenes y datos previos siguen disponibles. No realizar pruebas de baja o venta con mercancía real sin autorización.
- Solo tras CI aprobado y validación local fusionar rama candidata. Entonces se puede actualizar main con git switch main y git pull --ff-only.

## Rollback
Si solo se cambió el código desde RC7.3, regresar al commit de esa versión con esquema 10, conservar .env/volúmenes y reconstruir. Si existe corrupción o se requiere restaurar datos, no sobrescribir el origen: validar respaldo en proyecto aislado según RESPALDO.md. El rollback de código no deshace operaciones comerciales efectuadas mientras estuvo activo.

## Límites y siguiente etapa
No es una certificación de producción. No se realizó una auditoría de la base local real ni una conciliación automática. La unicidad cruzada de códigos se aplica a escritores normales de aplicación; SQL administrativo directo no tiene esa garantía. No hay FK global sobre pedidos históricos. Galería adicional posterior al alta; CSV solo altas de producto con imagen principal. Quedan pendientes recuperación de cuenta/MFA, administración gráfica de usuarios, pruebas de producción y seguridad operativa. v2.2.0 se enfocará en inventario avanzado: disponibilidad, reservas, valoración y Kardex, sin eliminar las funciones actuales.
