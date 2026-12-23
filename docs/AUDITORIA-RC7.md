# RC7 — Auditoría integral
## RC7.2, alcance y decisión
Sin migración: se conserva el esquema 13 y la compatibilidad de respaldos RC6. Las comprobaciones se ejecutan sobre una instantánea de solo lectura. No se cambian cantidades, referencias ni historial.
Se revisaron los servicios de reservas, asignaciones, catálogo y ciclo operativo. El flujo normal bloquea la edición de variantes con inventario asociado; el esquema protege las identidades explícitas de las partidas. La FK compuesta protege propietario y pedido, pero una restauración con triggers deshabilitados puede introducir inconsistencias que los JOIN internos no revelaban.
Se incorporan controles críticos para partidas sin pedido/propietario válido, identidad explícita (también sin asignación), asignaciones con referencias faltantes, autoría de eventos de pedidos vigentes, estados sin pedido y transiciones inválidas. Los eventos de reserva/asignación de pedidos eliminados legítimamente pueden conservarse; no se clasifican automáticamente como huérfanos críticos. Una partida simple registrada antes de agregar variantes conserva su identidad histórica.
Se conserva el formato de manifiestos de respaldo, las reglas transaccionales y las rutas. No se afirma ausencia de carreras ni cobertura de todos los fallos posibles; las pruebas de concurrencia y recuperación existentes deberán pasar antes de Stable.
## Puerta de aceptación
1. Ejecutar validar-local.ps1 sin -SoloPruebas.
2. Ejecutar validar-integracion-local.sh en Git Bash; laboratorio con datos sintéticos.
3. Reconstruir WESPORTS solo tras aprobar las pruebas; esquema 13 existente, sin migración.
4. Ejecutar npm run audit:integrity desde el contenedor app. Debe reportar cero críticos. Las advertencias históricas son revisión manual, no reparación automática.
5. Consultar plan:reconcile si existen advertencias. No ejecutar correcciones sin respaldo y verificación explícita.
RC7.3 revisará resultados, riesgos de concurrencia y compatibilidad de respaldo antes de consolidar. POS queda fuera de RC7.

## RC7.3, consolidación
Los servicios de alta, cambio de estado y edición de partidas ya adquirían lockIdentity antes de bloquear el pedido. Las entradas de reserva histórica, reserva por partida, vinculación y liberación sin asignar siguen ahora ese orden. Esta serialización puede reducir concurrencia entre pedidos, pero evita la inversión del bloqueo con escritores de identidad. No implica que todas las operaciones de inventario sean libres de deadlocks; los conflictos PostgreSQL 40P01/40001/55P03 se presentan como 409 para recargar, sin repetición automática.
La restauración verifica el manifiesto RC6 y luego ejecuta audit:integrity con la cuenta limitada de la aplicación. Si falla, conserva el destino aislado y no inicia la aplicación; las advertencias históricas no bloquean. No se cambia el formato de respaldos ni el esquema.
La regresión de concurrencia comprueba pg_locks y FOR UPDATE NOWAIT en la base desechable; no modifica las reglas de cantidad ni debilita los casos existentes. Antes de Stable deben aprobarse ambas puertas locales, cero críticos en la instalación real y aceptación funcional. No eliminar las ramas de auditoría sin verificar su contenido.

## Cierre de v2.2.0
RC7.3 fue aceptada por confirmación del propietario e integrada en main. La rama de preparación estable sólo modifica metadatos y documentación; no cambia servicios, migraciones ni scripts operativos. La validación exacta y la aceptación de la versión 2.2.0 siguen siendo requisito para publicar su etiqueta. Las confirmaciones locales no equivalen a una ejecución de Actions ni a una auditoría externa.

## Ajuste de aceptación: Listo para entregar
Después de RC7.3 y de preparar Stable se acordó ampliar el ciclo. La migración 014 introduce esquema 14 y actualiza guardas, auditoría y manifiesto. Las afirmaciones de esquema 13 de secciones previas son históricas. No hay finalización ni venta desde pedidos hasta POS. La aceptación del nuevo esquema y ambas puertas locales sigue pendiente.
