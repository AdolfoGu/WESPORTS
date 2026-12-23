# Validación local sin minutos de GitHub Actions
GitHub Actions puede permanecer sin cuota. No se considera aprobado un CI fallido, ausente o sin logs. La puerta local complementa la aceptación visual; no es una certificación automática de todo el CI.

## Windows / PowerShell
Con Docker Desktop activo en modo contenedores Linux, desde la raíz del repositorio:

~~~powershell
git fetch origin
git switch modernizacion/v2.3.0-pos-rc1
git pull --ff-only
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\validar-local.ps1
~~~

El bypass se limita al proceso de PowerShell que ejecuta el script revisado; no cambia la política del equipo. Se requiere conexión inicial a Docker Hub/GHCR y npm para descargar imágenes y dependencias, así como para la auditoría de npm. No requiere instalar Node en Windows.
El script valida el commit HEAD, rechaza modificaciones de archivos versionados, extrae una copia del árbol Git sin archivos locales privados, crea PostgreSQL 17 desechable con credenciales aleatorias y sin puertos publicados, ejecuta las pruebas reales con WESPORTS_PG_TEST=1 y Node 22, revisión de sintaxis JS/EJS/bash, npm audit, Semgrep y Gitleaks. Retira sólo sus recursos efímeros. No monta volúmenes de la instalación de trabajo ni inicia sus servicios. Los secretos reales no se copian al laboratorio.
Para iterar rápidamente puede usarse -SoloPruebas, que omite explícitamente los tres análisis de seguridad; no sustituye la puerta completa.
Si falla cualquier comando, no aceptar la versión. Compartir el error y la línea de versión/commit; nunca contraseñas ni archivos .env.

## RC7.1: laboratorio integral
Requisitos adicionales: Git Bash (Windows) o Bash, Node.js 22 con npm, Python 3.9+ invocable como python3, Docker Compose v2, acceso inicial a registros y npm. En Windows el Docker Desktop debe usar contenedores Linux. No se requieren credenciales reales. Desde Git Bash, en la raíz del repositorio y en la rama o commit que se desea validar:

~~~bash
bash scripts/validar-integracion-local.sh
~~~

Usa los mismos scripts de CI para HTTP/sesión tras reinicio, transacciones con rol limitado, Chromium (Playwright 1.56.1), estructura XLSX y restauración aislada. Extrae HEAD a un directorio temporal, rechaza cambios versionados, y usa el puerto localhost:33001. No usa el .env ni los volúmenes de wesports-pg. Rechaza proyectos wesports-pg-ci o wesports-restore-ci preexistentes sin borrarlos. Las capturas y archivos de ejemplo contienen sólo datos sintéticos; quedan en ui-screenshots/rc7-<identificador>. Si hay un fallo, la ejecución no cuenta como aprobada; conserva las capturas disponibles. El laboratorio se elimina al terminar, no la instalación de trabajo. No ejecutar los scripts de smoke por separado contra la base real.

Ejecutar también validar-local.ps1 sin -SoloPruebas para cubrir pruebas unitarias, integración SQL y seguridad. Ambas puertas deben pasar para afirmar validación integral. El resultado debe corresponder al commit exacto que se pretende liberar; no sustituirlo por el resultado de un RC anterior.

Después de la puerta aprobada y con esquema 14 ya instalado, actualizar la app de trabajo con docker compose -p wesports-pg up -d --build --wait; consultar la auditoría de integridad con docker compose -p wesports-pg exec -T app npm run --silent audit:integrity y realizar la aceptación funcional. No borrar volúmenes ni migrar otra vez. Para esquema 13, seguir la migración 014 y respaldo de origen documentados en INVENTARIO-PEDIDOS-STABLE.md.
Los commits pueden incluir [skip ci] durante la falta de cuota; no se eliminan los workflows. Revisar el resultado de la puerta local y la aceptación antes de fusionar. Si se configura protección de rama que exige CI, no eludirla: resolver la política o recuperar un runner aprobado.

## POS RC3.1 / esquema 15
Antes de actualizar el código RC2, detener app y demás escritores, generar respaldo con RC2 y restaurarlo en proyecto aislado nuevo. Conservar el origen. Luego actualizar la rama, ejecutar validar-local.ps1 y validar-integracion-local.sh. Sólo después de ambas puertas y respaldo comprobado: `docker compose -p wesports-pg up -d --wait postgres`; `docker compose -p wesports-pg exec -T postgres psql -U wesports_owner -d wesports --no-psqlrc -v ON_ERROR_STOP=1 -f /docker-entrypoint-initdb.d/16-pos-payments.sql`. Tras COMMIT iniciar app y auditar. No ejecutar código anterior sobre esquema 15. Pruebas de pago sólo con datos sintéticos hasta aceptación y devoluciones.

## RC4.1 / esquema 16
Verificar primero esquema 15 con RC3.1. Respaldar y restaurar usando código RC3.1 y origen detenido antes de actualizar. Ejecutar ambas puertas de validación en RC4.1, después aplicar `docker compose -p wesports-pg exec -T postgres psql -U wesports_owner -d wesports --no-psqlrc -v ON_ERROR_STOP=1 -f /docker-entrypoint-initdb.d/17-pos-discounts.sql` tras recrear postgres con el nuevo montaje. Si el origen sigue en 14, completar RC3.1 primero. Nunca iniciar app contra esquema incompatible.

## POS RC4.2 / esquema 17
En la rama modernizacion/v2.3.0-pos-rc4.2 ejecutar ambas puertas sobre el mismo HEAD. La integración crea esquema 17 en un proyecto desechable y verifica promoción por SKU, pago, permisos y respaldo/restauración. La instalación existente sigue en esquema 16 hasta ejecutar una migración explícita. No iniciar actualización real sin validar ambos scripts, revisar avisos de dependencias y respaldar/restaurar esquema 16 con su versión compatible. Seguir el procedimiento de [RC4.2](POS-RC4.2.md); no usar la restauración 17 con respaldos 16 ni borrar volúmenes del origen.

## POS RC9 / esquema 21
La entrega consolidada se valida con scripts/validar-entrega-pos.ps1, que invoca ambas puertas para el mismo HEAD. El laboratorio Compose instala 21 y ejercita promociones por cantidad, caja, impresión, devolución integral y crédito/abono. El respaldo de trabajo se restaura primero con su código de esquema original. Ver [procedimiento RC9](POS-RC9.md). No activar la base real ni fusionar main por haber creado código sin ejecutar pruebas.
