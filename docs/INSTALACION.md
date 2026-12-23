# Instalación y configuración · WESPORTS 2.4.0

Esta guía cubre una instalación local nueva de Experience Edition con PostgreSQL 17, esquema 21. La base comienza vacía y no incluye cuentas predeterminadas, productos ni clientes.

## 1. Requisitos

- Docker Engine con contenedores Linux y Docker Compose v2 (en Windows/macOS, Docker Desktop con el motor Linux iniciado).
- Git o el archivo de código fuente de la [Release v2.4.0](https://github.com/AdolfoGu/WESPORTS/releases/tag/v2.4.0).
- Navegador moderno, conexión para descargar imágenes y dependencias durante la primera construcción, espacio suficiente para datos y respaldos.
- Los comandos siguientes utilizan Bash (Git Bash en Windows). Node.js no es necesario en el equipo anfitrión si se utiliza Docker.

## 2. Descargar

```bash
git clone --branch v2.4.0 https://github.com/AdolfoGu/WESPORTS.git
cd WESPORTS
cp .env.example .env
```

También puedes descomprimir el ZIP de la Release y ejecutar los comandos desde su raíz. No sobrescribas un archivo .env existente. Si ya utilizas WESPORTS, sigue la sección de actualización en lugar de crear otra instalación sobre el mismo proyecto Compose.

## 3. Configurar secretos

Genera tres valores aleatorios independientes (el comando imprime tres líneas):

```bash
docker run --rm node:22-bookworm-slim node -e "for(let i=0;i<3;i++)console.log(require('node:crypto').randomBytes(48).toString('hex'))"
```

Edita .env con un editor local y asigna un valor distinto a cada variable, sin reutilizarlos:

| Variable | Uso |
| --- | --- |
| SESSION_SECRET | Firma de sesiones, mínimo 32 bytes |
| POSTGRES_OWNER_PASSWORD | Contraseña administrativa de PostgreSQL |
| POSTGRES_APP_PASSWORD | Contraseña del usuario de aplicación, mínimo 16 caracteres |
| ALLOW_SIGNUP | true temporalmente para crear la primera cuenta; false después |
| ENABLE_UPLOADS | true para permitir fotografías |

No publiques ni compartas el archivo .env. Mantén el origen local predeterminado y COOKIE_SECURE=false para HTTP local. Las contraseñas de un volumen existente no se modifican al editar .env.

## 4. Iniciar

Los ejemplos usan el proyecto Compose wesports-pg. Antes de iniciar una instalación nueva, comprueba que no exista otro proyecto o volumen con ese nombre. Si ya existe, conserva su configuración y utiliza un nombre de proyecto distinto en **todos** los comandos de esta guía; libera el puerto 3000 antes de iniciar.

```bash
docker compose -p wesports-pg up -d --build --wait
docker compose -p wesports-pg ps
```

Abre [http://localhost:3000](http://localhost:3000). El primer arranque de un volumen vacío aplica las migraciones automáticamente. El puerto se publica únicamente en 127.0.0.1 y PostgreSQL no expone su puerto al anfitrión.

Comprueba el esquema:

```bash
docker compose -p wesports-pg exec -T postgres psql -U wesports_owner -d wesports -Atc "SELECT MAX(version) FROM wesports.schema_version;"
```

Resultado esperado: 21.

## 5. Crear la cuenta administradora inicial

1. En .env establece ALLOW_SIGNUP=true y recrea únicamente la aplicación si ya está iniciada:

   ```bash
   docker compose -p wesports-pg up -d --no-deps --wait app
   ```

2. Visita [http://localhost:3000/signup](http://localhost:3000/signup). Registra tu propia cuenta con nombre, puesto, correo y contraseña de al menos 12 caracteres (máximo 72 bytes). Las cuentas nuevas tienen rol consulta.
3. Desde la terminal local autorizada, consulta el identificador de tu cuenta:

   ```bash
   docker compose -p wesports-pg exec -T postgres psql -U wesports_owner -d wesports -c "SELECT id, email, role FROM wesports.users ORDER BY email;"
   ```

4. Identifica tu correo y sustituye ID_USUARIO por el ID exacto correspondiente. No uses el correo como identificador:

   ```bash
   docker compose -p wesports-pg exec -T app node src/cli/set-role.js ID_USUARIO admin
   ```

5. Restablece ALLOW_SIGNUP=false en .env y aplica la configuración:

   ```bash
   docker compose -p wesports-pg up -d --no-deps --wait app
   ```

6. Inicia sesión con tu cuenta. El puesto no concede permisos. Para los demás operadores usa el rol apropiado: admin, almacen, ventas o consulta. No publiques resultados de consultas que contengan datos personales.

## 6. Operación cotidiana

```bash
# Ver estado
docker compose -p wesports-pg ps
# Detener sin borrar datos
docker compose -p wesports-pg stop
# Volver a iniciar
docker compose -p wesports-pg up -d --wait
# Diagnosticar errores
docker compose -p wesports-pg logs --tail=100 app postgres
# Auditoría comercial de solo lectura
docker compose -p wesports-pg exec -T app npm run --silent audit:integrity
```

Los volúmenes pg17_data y pg_uploads conservan información y fotografías. No ejecutes docker compose down -v en una instalación que quieras conservar. Protege los secretos, las imágenes y los respaldos; consulta [Respaldo y recuperación](RESPALDO.md).

## 7. Actualizar una instalación existente

Si ya tienes esquema 21, verifica un respaldo restaurable, conserva el mismo nombre de proyecto Compose y sus secretos, actualiza el código y reconstruye la aplicación con docker compose -p wesports-pg up -d --build --wait. No repitas migraciones. Comprueba el esquema, la auditoría y el acceso antes de usarla.

Si la versión de esquema es anterior a 21, **no arranques esta versión directamente sobre los datos anteriores**. Restaura un respaldo con su versión original, ensaya migraciones en un entorno aislado y sigue las guías históricas de actualización apropiadas, como [POS RC9](POS-RC9.md). Una instalación nueva no requiere esos pasos manuales.

## 8. Seguridad y ayuda

La configuración predeterminada es local; no publiques el puerto directamente en Internet. Para acceso remoto se requiere una evaluación adicional de TLS, proxy, cookies, control de acceso y recuperación. Consulta [SECURITY.md](../SECURITY.md) y [publicación](PUBLICACION.md). Los reportes de vulnerabilidad deben enviarse por un canal privado.
