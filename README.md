<div align="center">
  <img src="src/public/favicon.svg" width="96" height="96" alt="WESPORTS">
  <h1>WESPORTS</h1>
  <p><strong>Experience Edition — Gestión comercial integral, punto de venta y analítica local.</strong></p>
  <p>
    <a href="https://github.com/AdolfoGu/WESPORTS/releases/latest"><img src="https://img.shields.io/github/v/release/AdolfoGu/WESPORTS?label=version&amp;color=2563EB" alt="Latest release"></a>
    <img src="https://img.shields.io/badge/Node.js-22-339933" alt="Node.js">
    <img src="https://img.shields.io/badge/PostgreSQL-17-4169E1" alt="PostgreSQL">
    <img src="https://img.shields.io/badge/Docker-Compose-2496ED" alt="Docker">
    <img src="https://img.shields.io/badge/deployment-self--hosted-orange" alt="Self-hosted">
    <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-blue" alt="MIT license"></a>
  </p>
  <p><a href="https://github.com/AdolfoGu/WESPORTS/releases/latest"><img src="https://img.shields.io/badge/Descargar-%C3%BAltimo%20release-2563EB?style=for-the-badge&amp;logo=github&amp;logoColor=white" alt="Descargar último release"></a></p>
  <p><a href="https://github.com/AdolfoGu/WESPORTS/releases">Releases</a> · <a href="#instalación-rápida">Instalación</a> · <a href="docs/USUARIO.md">Manual de usuario</a> · <a href="#documentación">Documentación</a> · <a href="SECURITY.md">Security</a></p>
</div>

## ¿Qué es WESPORTS?

WESPORTS es una plataforma de código abierto y autohospedada que reúne las operaciones de un negocio comercial en una sola aplicación: desde administrar productos y existencias hasta registrar ventas, pedidos, promociones y movimientos de caja.

Está orientada a negocios que necesitan mantener sus datos bajo su propio control, con una interfaz en español y operación local sin servicios de nube obligatorios.

**Versión:** 2.4.0 · **Base de datos:** PostgreSQL 17, esquema 21 · **Moneda de operación:** MXN.

## Descarga

Accede al [último release](https://github.com/AdolfoGu/WESPORTS/releases/latest) para consultar sus notas y descargar el archivo de código fuente (Source code) de GitHub, o utiliza Git siguiendo las instrucciones de instalación. WESPORTS se ejecuta con Docker Compose; no requiere un instalador independiente.

## Características principales

| Módulo | Funcionalidades |
| --- | --- |
| Catálogo | Productos, variantes, SKU, códigos de barras, fotografías, marcas, categorías y carga CSV. |
| Inventario | Existencias físicas, reservadas y disponibles; precios, costos, movimientos, valoración y alertas. |
| Pedidos | Partidas, reservas, estados operativos, cobertura e historial. |
| Punto de venta (POS) | Búsqueda y escaneo, carrito, pagos mixtos, cambio, tickets internos y devoluciones integrales. |
| Promociones | Descuentos manuales autorizados, porcentuales, NxM y por cantidad o volumen. |
| Caja | Apertura, entradas, retiros, efectivo esperado, arqueo y cierre. |
| Clientes y créditos | Límite de crédito, saldo, cargos y abonos por operación. |
| Dashboard y reportes | Indicadores, tendencias, rentabilidad estimada, exportaciones Excel/CSV y vista imprimible. |
| Asistente comercial | Analítica predictiva local, pronósticos y sugerencias de reposición sin APIs externas. |
| Administración | Roles, sesiones, auditoría comercial, respaldo y restauración aislada. |

## Experience Edition

La actualización 2.4.0 incorpora un sistema visual compartido, navegación agrupada, temas claro y oscuro, formularios adaptables y una experiencia de venta optimizada para escritorio y pantallas de menor tamaño.

En el POS, los atajos **F2** (escáner), **F4** (búsqueda) y **F8** (efectivo, cuando está disponible) facilitan la captura. Una barra de importe permite acceder al carrito y al cobro sin modificar las reglas comerciales existentes.

Consulta la [auditoría UX/UI y el sistema de diseño](docs/WESPORTS-EXPERIENCE.md) para conocer las mejoras, pruebas y límites de la revisión.

## Instalación rápida

### Requisitos

- Docker con contenedores Linux y Docker Compose v2.
- Git o el ZIP de la Release.
- Un navegador moderno.

Node.js y PostgreSQL se ejecutan dentro de Docker; no necesitas instalarlos por separado en el anfitrión.

### 1. Descargar el código

```bash
git clone --branch v2.4.0 https://github.com/AdolfoGu/WESPORTS.git
cd WESPORTS
cp .env.example .env
```

En Windows, utiliza Git Bash para los comandos de esta guía. Si ya existe un archivo .env o una instalación anterior, no los sobrescribas: consulta [actualización y configuración](docs/INSTALACION.md).

### 2. Configurar las variables de entorno

Genera tres secretos independientes:

```bash
docker run --rm node:22-bookworm-slim node -e "for(let i=0;i<3;i++)console.log(require('node:crypto').randomBytes(48).toString('hex'))"
```

Edita el archivo .env, asigna un valor distinto a SESSION_SECRET, POSTGRES_OWNER_PASSWORD y POSTGRES_APP_PASSWORD, y habilita temporalmente ALLOW_SIGNUP=true para crear la primera cuenta. No compartas este archivo.

### 3. Iniciar la aplicación

Utiliza un proyecto Compose nuevo si no tienes una instalación existente con ese nombre. Si ya existe, conserva sus secretos y datos y sigue la guía de actualización.

```bash
docker compose -p wesports-pg up -d --build --wait
```

Abre **[http://localhost:3000](http://localhost:3000)**.

En un volumen vacío, PostgreSQL inicializa automáticamente el esquema 21. La aplicación queda accesible sólo desde el equipo local.

### 4. Primer acceso

Registra tu propia cuenta. Las cuentas nuevas se crean con rol consulta, por lo que necesitarás asignar el rol administrador mediante la herramienta incluida.

La [guía de instalación completa](docs/INSTALACION.md#5-crear-la-cuenta-administradora-inicial) contiene los comandos para consultar tu ID, otorgar permisos y cerrar el registro. No hay cuentas ni contraseñas de demostración predeterminadas.

## Tecnologías y arquitectura

| Capa | Tecnología |
| --- | --- |
| Backend | Node.js 22 y Express 4 |
| Frontend | EJS, CSS y JavaScript nativo |
| Datos | PostgreSQL 17 |
| Autohospedaje | Docker Compose |
| Pruebas | Node.js test runner, PostgreSQL y Chromium/Playwright |

```text
WESPORTS/
├── src/
│   ├── routes/          # Rutas y permisos
│   ├── controllers/     # Solicitudes y respuestas
│   ├── services/        # Reglas de negocio
│   ├── repositories/    # Acceso a datos
│   ├── views/           # Interfaz EJS
│   └── public/          # Estilos y scripts
├── db/                  # Esquema y migraciones SQL
├── scripts/             # Validación, respaldo y recuperación
├── test/                # Pruebas automatizadas
└── docs/                # Guías y documentación
```

## Datos, actualización y respaldo

Los volúmenes Docker conservan la información de PostgreSQL y las fotografías. Detener los contenedores no elimina estos datos. **No uses docker compose down -v sobre una instalación que quieras conservar.**

La versión 2.4.0 mantiene el esquema 21: si ya utilizas ese esquema, no requiere repetir migraciones. Respaldar, verificar la restauración y mantener los mismos secretos y nombre de proyecto antes de actualizar. Para esquemas anteriores, seguir la guía correspondiente con una copia aislada.

Consulta [respaldo y recuperación](docs/RESPALDO.md) y [actualización](docs/INSTALACION.md#7-actualizar-una-instalación-existente).

## Documentación

| Guía | Contenido |
| --- | --- |
| [Instalación y configuración](docs/INSTALACION.md) | Requisitos, secretos, primera cuenta y operación local. |
| [Manual de usuario](docs/USUARIO.md) | Uso de los módulos comerciales. |
| [WESPORTS EXPERIENCE](docs/WESPORTS-EXPERIENCE.md) | Sistema de diseño y evaluación UX/UI. |
| [Arquitectura](docs/ARQUITECTURA.md) | Referencia técnica y contratos del sistema. |
| [Respaldo y recuperación](docs/RESPALDO.md) | Copias de seguridad y restauración aislada. |
| [Validación local](docs/VALIDACION-LOCAL.md) | Pruebas y controles de seguridad. |
| [Historial de versiones](CHANGELOG.md) | Cambios por versión. |
| [Historial de desarrollo](docs/HISTORIAL-DESARROLLO.md) | Referencia de entregas y decisiones anteriores. |

## Seguridad y alcance

- Diseñado para operación local; un despliegue expuesto a Internet requiere revisión adicional de TLS, proxy y controles de acceso.
- Los pagos se registran como importes declarados: no se procesan transacciones bancarias ni se emiten CFDI.
- No hay devolución parcial ni devolución automática de créditos con abonos.
- La analítica comercial es local y no generativa. Sus estimaciones no sustituyen la contabilidad.
- No se afirma certificación de seguridad, accesibilidad ni funcionamiento con todos los periféricos. Mantén copias privadas y verifica tu instalación antes de usarla con datos reales.

Para reportar una vulnerabilidad, consulta la [política de seguridad](SECURITY.md). No publiques datos sensibles en Issues.

## Contribuciones

Las sugerencias y mejoras son bienvenidas. Consulta [CONTRIBUTING.md](CONTRIBUTING.md), trabaja en una rama separada y utiliza datos sintéticos en las pruebas.

## Licencia

WESPORTS se distribuye bajo la [licencia MIT](LICENSE). Las dependencias mantienen sus licencias respectivas.

## Autor

Desarrollado por [Adolfo Gutiérrez](https://github.com/AdolfoGu).
