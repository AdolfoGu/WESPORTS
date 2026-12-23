# Seguimiento de auditoría RC2 (10 diciembre 2026)
Base auditada 718444c; presentación PR #27, correcciones PR #28. Los resultados de CI de cada commit se consultan en GitHub; no se reutilizan como prueba del nuevo commit.
| ID | Cambio | Verificación pendiente |
| --- | --- | --- |
| W-01 | Sesiones ligadas a HMAC de hash de contraseña, cambio obliga a nuevo login; las sesiones anteriores quedan inválidas. | Prueba de dos sesiones, revisar política de reautenticación. |
| W-02 | Bandas compactas, disponibilidad junto al SKU y columna de identidad fija, alcance global. | Geometría 1366/360 y prueba de scroll. |
| W-03 | Registro condicionado, 403 recuperable, alta rol Consulta. | Regresión acceso abierto/cerrado. |
| W-04 | Botón compacto de 38 px, confirmación. | Matriz de cinco anchos, dos temas. |
| W-05 | Enlaces de prosa subrayados. | axe y teclado. |
| W-06 | Respuestas de error comunes con estado y retorno seguro. | 403/404 y roles. |
| W-07 | Búsqueda y paginación 25 filas por propietario, alta plegable. | 10k filas; retorno a página y foco del pedido creado mediante ID y orden estable. |
| W-08 | Vista previa del saldo absoluto y motivo. | Reserva/liberación y concurrencia. |
| W-09 | Historial físico global y Kardex individual. | Trazabilidad por ID. |
| W-10 | Confirmación con ID, SKU, fecha, importe y unidades. | Escape y foco. |
| W-11 | Sharp decodifica y normaliza imagen, limita píxeles y tamaño. | Carga, rollback y formatos. |
| W-12 | Configuración de origen y proxy HTTPS documentada. | Staging real pendiente; no se publicó servicio. |
| W-13 | PR y CI como procedimiento de integración. | Bloqueo de GitHub rulesets por plan privado (403); no cambiar visibilidad. |
| W-14 | Alertas y enlaces directos por disponibilidad. | Comprobar filtros y periodo. |
| W-15 | Tokens 16/18/20/22 y máximo 24. | Matriz Chromium. |
| W-16 | Pie de versión desde package.json. | Prueba EJS. |
| W-17 | Aviso con registro y saldos. | Prueba modal/foco. |
| W-18 | Ocultación de columnas sin permiso. | Roles y acciones del servidor. |

Mantener esquema 11, .env y volúmenes. Las sesiones anteriores a RC2.2 requieren iniciar sesión. No se considera aceptación de producción sin staging TLS, revisión humana de accesibilidad y ensayo de restauración. No cambiar visibilidad del repositorio para habilitar reglas.

RC2.4: reorganización de Productos e Inventario solicitada tras validación local. Se conservan rutas, filtros, roles y acciones. Validar barra compartida, lectura de métricas y ambas vistas en CI y local.
