# Resumen comercial v1.6.0

## Acceso y consistencia
GET /resumen?days=7|30|90 (30 por defecto). El middleware exige sesión. No se recibe un ID de propietario desde la URL; los pedidos y ventas usan req.user.id en consultas parametrizadas. Se respeta la lectura compartida del inventario. El panel no modifica registros comerciales; una sola sentencia SQL produce todos los indicadores con un snapshot coherente. No se añade migración ni dependencia de ejecución. Las 37 rutas históricas se conservan; /dashboard sigue siendo pedidos.

## Definiciones
- Periodo: días naturales consecutivos, incluido hoy, zona America/Mexico_City. Rango temporal de ventas [medianoche inicial, medianoche posterior al último día).
- Confirmadas y unidades: operaciones actualmente confirmadas registradas dentro del periodo; suma de cantidad.
- Canceladas: ventas actualmente canceladas registradas dentro del periodo; unidades restituidas de esas ventas. No es el número de cancelaciones ejecutadas en el periodo. Los valores de periodos históricos pueden variar al cancelar.
- Serie diaria: unidades confirmadas por día de registro, incluidos días sin actividad; datos exactos en tabla accesible. Top 5 por unidades confirmadas, empate por modelo; no es facturación.
- Ventas legacy: contador de todo el historial del usuario, excluido de las cifras del periodo.
- Pedidos: fecha de pedido reconocida (ISO YYYY-MM-DD o D/M/YYYY con ceros opcionales), no fecha de creación. Fechas no reconocidas quedan fuera del periodo, pero se incluyen en total histórico. Con/sin detalles sólo indica existencia de líneas, no entrega ni avance real. Últimos cinco por fecha y número de pedido.
- Inventario: existencias actuales compartidas; modelos, suma de unidades, agotados (0), bajo (1–5). Umbral fijo provisional, no pronóstico ni política de reposición. Alertas de hasta ocho modelos, orden por cantidad y código.
- Sumas SQL como texto decimal, formato exacto BigInt; gráfico con escala acotada.
- No hay ingresos, precios, costos, margen, estado de entrega, historial de existencias ni indicadores de productividad por empleado: no existen campos suficientes.

## Pruebas y operación
Pruebas SQL con registros sintéticos verifican límites de fecha, propietario, estados, cantidades grandes y ausencia de datos. Prueba HTTP exige sesión y valida el filtro. Chromium comprueba render y flujos, gráficas con venta real de laboratorio, cancelación y adaptación móvil/oscura. La evidencia no contiene datos reales. Sin migración de esquema desde v1.5.0; reconstruir con los mismos secretos y volúmenes tras respaldo. Pendiente medir consultas con volúmenes representativos y definir índices adicionales si se necesitan. No certificar producción sólo por CI.

## Ampliación v1.7.0 (esquema 4)

La alerta de stock bajo compara existencias positivas con min_stock por modelo. Ingreso = cantidad × precio histórico en ventas confirmadas con precio conocido. Utilidad bruta estimada = cantidad × (precio histórico − costo histórico) sólo si ambos datos existen, visible al admin para sus ventas. Se muestra cobertura en número de operaciones; sin datos el importe es desconocido, no cero. Se excluyen canceladas y legacy. Se preservan las fechas de registro y la propiedad. El ingreso no equivale a factura o cobro ni la utilidad a ganancia neta.
