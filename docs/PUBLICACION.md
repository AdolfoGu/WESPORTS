# Distribución y publicación de WESPORTS

WESPORTS Experience Edition 2.4.0 se distribuye como código fuente independiente bajo MIT. Publicar el código no equivale a desplegar un servicio comercial en Internet.

## Comprobaciones antes de cada Release
- Verificar que el tag corresponde al commit revisado, que package.json y package-lock.json coinciden y que las pruebas locales e integración se han ejecutado sobre el contenido a distribuir.
- Revisar archivos, recursos gráficos, derechos, metadatos, referencias Git, comentarios y artefactos. El escaneo de secretos no sustituye la revisión manual de privacidad.
- Excluir instalaciones, datos personales, datos comerciales, credenciales, archivos .env, respaldos y capturas privadas. No copiar el historial de repositorios privados a la distribución.
- Conservar el archivo LICENSE; las dependencias mantienen sus licencias.
- Usar el código fuente ZIP o tar.gz generado por GitHub. No adjuntar volúmenes de Docker, bases ni imágenes de clientes.
- Proteger main, revisar contribuciones y usar un canal privado para reportar vulnerabilidades (ver [SECURITY.md](../SECURITY.md)).

## Puerta distinta: operación pública
TLS, proxy confiable, cookies Secure, secretos, límites, recuperación de cuenta, MFA, monitoreo, pruebas de carga y revisión de accesibilidad/seguridad integral siguen siendo necesarios. No desplegar directamente el Compose local en Internet. Revisar respaldo restaurable y autorización de datos antes de ponerlo en servicio.

## Pruebas de laboratorio
La suite incluye lectura concurrente de 12 informes/indicadores sobre 4,000 ventas sintéticas con comprobación de alcance y exactitud, y smoke de navegación Chromium (idioma, encabezado principal, enlace de salto y adaptación). Son controles acotados, no una auditoría WCAG ni una prueba de carga de producción.

### Publicación mediante un proxy HTTPS
En el entorno de Compose define APP_ORIGIN con el origen HTTPS exacto, COOKIE_SECURE=true y TRUSTED_PROXY_IP con la IP del único proxy que alcanza Express. Mantén la publicación del backend en loopback. El proxy debe sobrescribir los encabezados reenviados y redirigir HTTP a HTTPS. Comprueba en staging que el login emite la cookie Secure/HttpOnly y el encabezado HSTS, y que la aplicación rechaza otros orígenes. El entorno local sigue admitiendo HTTP en localhost.
