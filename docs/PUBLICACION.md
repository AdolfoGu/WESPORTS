# Preparación para publicación pública

**No cambiar visibilidad todavía.** Código público no significa servicio en producción.

## Descripción propuesta de GitHub
Plataforma de gestión comercial: catálogo, inventario, ventas, pedidos, reportes y analítica predictiva local con Node.js, PostgreSQL y Docker.

Topics sugeridos: nodejs, express, postgresql, docker-compose, inventory-management, sales-management, analytics, ejs.

## Puerta de publicación
- Revisar el resultado de auditoría privada de historial, rotar credenciales históricas si existen, no publicar sus valores.
- Revisar todos los refs, tags, PR, issues, comentarios, archivos binarios, artefactos y datos de autoría. El escáner de secretos no identifica todos los datos personales, derechos de autor ni credenciales.
- Los PDF universitarios originales y recursos gráficos obsoletos se quitaron del árbol actual, pero siguen en commits anteriores y rama de respaldo. Borrar ramas no borra historial alcanzable desde main.
- Confirmar autoría y permisos de colaboradores y recursos; elegir una licencia explícita. El campo ISC heredado de package.json no prueba autorización de todos los titulares. No declarar el proyecto open source sin licencia aprobada.
- Recomendado: conservar este repositorio como archivo privado y crear otro público con una instantánea limpia de v2.0 revisada, sin historial, PR/artefactos ni configuración privada. No hacerlo hasta autorización del propietario.
- Si se desea publicar el mismo repositorio con historial, requiere revisión y saneamiento independiente, incluyendo referencias y copias; no reescribir ni eliminar el historial unilateralmente.
- No publicar instalaciones, datos, respaldos, secretos ni capturas comerciales reales. Revisar documentación y ejemplos de CI antes de compartir.
- Configurar protección de rama, revisión de cambios, escaneo de secretos y política de reporte privado. La conexión usada para desarrollo no permite editar About/visibilidad ni borrar ramas; realizar cambios de metadata desde Settings/About con permisos del propietario.

## Puerta distinta: operación pública
TLS, proxy confiable, cookies Secure, secretos, límites, recuperación de cuenta, MFA, monitoreo, pruebas de carga y revisión de accesibilidad/seguridad integral siguen siendo necesarios. No desplegar directamente el Compose local en Internet. Revisar respaldo restaurable y autorización de datos antes de ponerlo en servicio.

## Pruebas de laboratorio
La suite incluye lectura concurrente de 12 informes/indicadores sobre 4,000 ventas sintéticas con comprobación de alcance y exactitud, y smoke de navegación Chromium (idioma, encabezado principal, enlace de salto y adaptación). Son controles acotados, no una auditoría WCAG ni una prueba de carga de producción.

### Publicación mediante un proxy HTTPS
En el entorno de Compose define APP_ORIGIN con el origen HTTPS exacto, COOKIE_SECURE=true y TRUSTED_PROXY_IP con la IP del único proxy que alcanza Express. Mantén la publicación del backend en loopback. El proxy debe sobrescribir los encabezados reenviados y redirigir HTTP a HTTPS. Comprueba en staging que el login emite la cookie Secure/HttpOnly y el encabezado HSTS, y que la aplicación rechaza otros orígenes. El entorno local sigue admitiendo HTTP en localhost.
