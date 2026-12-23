# Seguridad de WeSports

Reportar vulnerabilidades al propietario por un canal privado; no abrir issues públicos con información sensible. No adjuntar credenciales, datos reales, imágenes, hashes de contraseña o respaldos. No probar contra instalaciones sin autorización.

La versión 2.0 incluye cuenta PostgreSQL limitada, consultas parametrizadas, transacciones, restricciones, RBAC, propiedad, CSRF, sesiones persistentes con caducidad y revocación, límites distribuidos, CSP de recursos locales y escaneo de código/secretos en CI. El asistente no utiliza API externa ni herramientas de escritura. La verificación de firma JPEG/PNG no equivale a análisis integral de archivos. Los respaldos contienen información sensible y deben protegerse.

Mantener el historial privado hasta revisar derechos, privacidad, documentos originales y credenciales históricas; quitar archivos del árbol activo no los elimina de Git. No hay certificación de producción. El Compose predeterminado sólo publica en loopback y no configura TLS. Pendientes: proxy/TLS seguro, recuperación de cuenta, MFA, validación con datos reales, pruebas de rendimiento y auditoría integral. Ver docs/PUBLICACION.md.
