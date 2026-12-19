# Crowned CRM: puesta en marcha

Crowned CRM es este fork de [Twenty](https://github.com/twentyhq/twenty) con la marca Crowned (blanco y negro, corona dorada) y un modelo de datos para leads, webinars, pipeline de ventas y cash collected.

## Qué necesitas

- Un VPS con Ubuntu 24.04, **mínimo 2 vCPU y 4 GB de RAM** (por ejemplo Hetzner CX22, unos 4 a 5 € al mes). Con 2 GB se queda corto.
- Un dominio o subdominio, por ejemplo `crm.tudominio.com`.
- Este repo en GitHub (la imagen Docker la construye GitHub Actions, no el VPS).

## 1. Construir la imagen (una vez, y en cada cambio)

1. Haz merge del PR a `main`. El workflow **Crowned CRM image** construye la imagen y la sube a `ghcr.io/samuelcoronado411-cmyk/crowned-crm:latest` (tarda unos 20 a 30 minutos).
2. Como el repo es privado, la imagen también lo es. Crea un token en GitHub: Settings > Developer settings > Personal access tokens (classic) > permiso `read:packages`. Lo usas en el paso 3.

## 2. Preparar el dominio

En tu proveedor de DNS crea un registro `A`: `crm` apuntando a la IP del VPS.

## 3. Instalar en el VPS

```bash
# Docker
curl -fsSL https://get.docker.com | sh

# Archivos de despliegue
mkdir -p ~/crowned && cd ~/crowned
# copia aquí docker-compose.yml, Caddyfile, .env.example y setup-crowned-crm.mjs de esta carpeta

cp .env.example .env
nano .env   # rellena CRM_DOMAIN, SERVER_URL, PG_DATABASE_PASSWORD y ENCRYPTION_KEY
# claves: openssl rand -hex 32   y   openssl rand -base64 32

echo TU_TOKEN | docker login ghcr.io -u samuelcoronado411-cmyk --password-stdin
docker compose up -d
```

Abre `https://crm.tudominio.com` (Caddy saca el certificado HTTPS solo). Crea tu cuenta: la primera cuenta es la dueña del workspace.

## 4. Crear el modelo de datos de Crowned

1. En el CRM: Settings > APIs & Webhooks > crea una API key con rol Admin y copia el token.
2. En el VPS (o en tu computadora con Node 18+):

```bash
docker run --rm -v "$PWD":/app -w /app \
  -e CRM_URL=https://crm.tudominio.com -e CRM_API_KEY=EL_TOKEN \
  node:22-alpine node setup-crowned-crm.mjs
```

Crea esto (se puede correr varias veces sin duplicar nada):

| Dónde | Qué |
| --- | --- |
| Personas (leads) | Estado del lead, Fuente, Instagram, Campaña (UTM) |
| Webinars | Fecha y hora, Link |
| Registrados al webinar | Email, Teléfono, Asistencia, Fuente, Registrado el, Webinar, Lead |
| Pagos (cash collected) | Monto, Fecha de pago, Método, Estado, Cliente, Venta |
| Oportunidades (pipeline) | Etapas: Nuevo lead, Llamada agendada, Llamada hecha, Oferta enviada, Ganado, Perdido |

## 5. Conectar el dashboard de tracking

El dashboard lee el CRM con una API key (créala igual que en el paso 4, mejor con un rol de solo lectura).

- REST: `GET https://crm.tudominio.com/rest/payments?filter=status[eq]:PAID` con `Authorization: Bearer TOKEN`.
- GraphQL (`POST /graphql`), cash collected total:

```graphql
{ payments(filter: { status: { eq: PAID } }) { totalCount sumAmountAmountMicros } }
```

Los montos vienen en micros: `amountMicros / 1_000_000` = dinero real.

Para meter registrados del webinar desde tu landing: `POST /rest/webinarRegistrants` con `{ "name": "...", "email": { "primaryEmail": "..." }, "source": "INSTAGRAM" }`.

## Varios clientes

Hoy: un workspace por instancia (lo más simple y suficiente para el webinar). Para varios clientes en la misma instancia, activa `IS_MULTIWORKSPACE_ENABLED=true`, crea un registro DNS comodín `*.crm.tudominio.com` y cambia el Caddyfile a un certificado comodín. Cada cliente tiene su subdominio y sus datos separados; corre el script del paso 4 en cada workspace.

## Copias de seguridad

```bash
docker compose exec db pg_dump -U postgres default | gzip > backup-$(date +%F).sql.gz
```

## Actualizar

```bash
docker compose pull && docker compose up -d
```

## Licencia

Twenty es AGPL-3.0 (con partes bajo licencia comercial de Twenty, marcadas `/* @license Enterprise */`). Si das acceso al CRM a otras personas por internet (clientes, equipo), la AGPL te obliga a ofrecerles el código fuente de tu versión modificada. Mantener este fork disponible para ellos cumple con eso.
