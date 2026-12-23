# WESPORTS v2.3.0 RC9 — Entrega consolidada del POS

## Estado de la entrega
Candidata de código, NO versión estable ni autorización de migración. Se conserva la rama modernizacion/v2.3.0-pos-rc4.3 para evitar nuevos cambios de rama durante la consolidación. La aplicación de trabajo no se modifica desde GitHub. Main conserva v2.2.0; RC4.2 permanece en su rama original. La aceptación previa del propietario no sustituye logs de pruebas o respaldo.

## Alcance incorporado
| Etapa | Código candidato |
|---|---|
| RC4.3 / 018 | Promociones NxM, cada N y volumen por SKU. Selección por prioridad, ahorro efectivo e ID; sin acumulación. Segmentos exactos, cotización firmada v5, recotización, pagos y movimientos. |
| RC5 / 019 | Una caja abierta por usuario de ventas o admin; apertura, entradas y retiros, cierre con diferencia justificada. Cobro exige caja y vincula efectivo neto en la misma transacción. |
| RC6 | Comprobante interno imprimible desde navegador, CSS de impresión y PDF en laboratorio. Sin CFDI, pasarela bancaria ni garantía de impresora térmica específica. |
| RC7 / 020 | Devolución integral de un recibo propio por su vendedor/admin, caja abierta, motivo, recepción física confirmada. Cancela todas sus ventas sin reescribir sus importes; restituye incluso segmentos gratuitos. Egreso por efectivo neto y reembolso externo declarado por los importes originales. No se admiten devoluciones parciales. |
| RC8 / 021 | Clientes propios de admin, contacto opcional, límite editable, activo/inactivo, saldo por operación, pago mixto con crédito, abonos exactos por venta y método. No genera intereses, cargos automáticos ni consulta de buró. |
| RC9 | Restricciones diferidas, auditoría cruzada, huellas de respaldo y restauración, prueba SQL consolidada, Chromium y validación única. |

### Decisiones comerciales de esta candidata
- Una regla por SKU; las unidades de un SKU no se mezclan con otra variante. El descuento manual autorizado reemplaza todas las promociones automáticas.
- Caja y clientes quedan aislados por usuario; sólo administración puede otorgar crédito y registrar abonos. Los métodos de tarjeta y transferencia son declaraciones, no órdenes a terceros. El crédito no suma efectivo hasta recibir un abono en efectivo.
- Las devoluciones son integrales y del propietario original de la operación, con caja abierta. Si una venta a crédito no tiene abonos, se revierte el crédito junto con la devolución. Si ya recibió un abono, la devolución automática se bloquea para conciliación (sin abonar ni alterar datos automáticamente). Los reportes existentes excluyen ventas canceladas en el periodo original; no se presenta como contabilidad fiscal por fecha de devolución.
- No se incorporan clientes históricos ni créditos inferidos, ni se vinculan retrospectivamente cajas a recibos anteriores. Desactivar clientes conserva su saldo. Los datos de clientes se almacenan localmente y forman parte del respaldo confidencial.
- Un recibo V5 permite hasta 40 SKU y hasta 80 segmentos. Las existencias y el precio de catálogo no se modifican por la promoción, salvo la salida/restauración de cantidades.

## Una sola puerta de validación
Desde PowerShell en la raíz del repositorio, Docker Desktop Linux iniciado, Git Bash, Node 22 (instalado o portable en LOCALAPPDATA/WESPORTS-tools) y Python 3.9+ como python3:

    git pull --ff-only
    powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\validar-entrega-pos.ps1

Este comando ejecuta validar-local.ps1 y validar-integracion-local.sh sobre el mismo HEAD limpio. Se esperan 160 pruebas (conteo de código, no resultado verificado), análisis npm/Semgrep/Gitleaks y flujo Chromium de apertura de caja, descuento manual, promoción porcentual, 2x1, ticket PDF, devolución, cliente/crédito/abono y corte. El respaldo de laboratorio exige restaurar evidencia de promociones, caja, devoluciones y crédito. Se utilizan proyectos efímeros, puerto 33001 y credenciales aleatorias. No toca wesports-pg. No confundir umbral high de npm audit con cero avisos; revisar los moderados reportados anteriormente.

## Activación: sólo tras puertas aprobadas
1. Conservar los logs de ambas puertas y revisar avisos de seguridad. No desplegar si falla un paso.
2. Consultar MAX(version) del origen. Si sigue en esquema 17, detener app y demás escritores, utilizar el commit RC4.2 136b2b86b741e486bbc6c4a0e632d94e8777890f para reconstruir la imagen de respaldo sin iniciar el servicio, respaldar con scripts compatibles y verificar restauración aislada. Si está en otro esquema, utilizar el código original de ese esquema; no suponer que es 17. No usar el script de restauración RC9 con respaldos 17.
3. Regresar a la rama candidata con árbol limpio. Recrear sólo postgres preservando su volumen y verificar el esquema actual. Como propietario aplicar las migraciones pendientes en orden 018, 019, 020, 021 (montajes 19-pos-quantity-promotions.sql, 20-pos-cash.sql, 21-pos-refunds.sql, 22-pos-customers-credit.sql) con psql --no-psqlrc -v ON_ERROR_STOP=1. Detenerse ante cualquier error; no repetir migraciones anteriores sobre esquemas posteriores.
4. Confirmar MAX(version)=21, reconstruir app, auditar integridad y verificar aceptación con datos sintéticos en entorno aislado. Sólo entonces considerar fusionar a main y etiquetar v2.3.0 estable. Nunca ejecutar down -v sobre origen ni simular ventas en el inventario real.

## Limitaciones y verificación
El código se publicó por incrementos en la misma rama. Se realizaron comprobaciones de sintaxis y cálculos puros aislados; no se dispone de Docker/PostgreSQL/Chromium del usuario desde esta conversación. La prueba integral SQL y las de navegador se añadieron pero deben ejecutarse localmente. No hay certificación fiscal, integración física de impresora ni pasarela bancaria. La fusión y publicación estable permanecen pendientes.

## Preparación de v2.3.0
El propietario reportó aprobadas la validación conjunta de fde4c57720530e58cd15d29f613a2bc5a4e93f31, la restauración, el ensayo y la actualización operativa. No se adjuntaron los logs finales completos. El cambio de versión conserva el esquema 21 y modifica sólo metadatos, prueba de coherencia de versión y documentación. Antes de fusionar y etiquetar, ejecutar la puerta conjunta sobre el HEAD de publicación; no repetir las migraciones en instalaciones ya actualizadas a 21. Conservar los respaldos de origen y los registros de validación.
