# Crowned CRM: puesta en marcha

Crowned CRM es este fork de [Twenty](https://github.com/twentyhq/twenty) con la marca Crowned (blanco y negro, corona dorada) y un modelo de datos para leads, webinars, pipeline de ventas y cash collected.

## Opción gratis (recomendada): Oracle Cloud Always Free + DuckDNS

Coste: 0 €. Oracle pide una tarjeta solo para verificar la cuenta. Deja la cuenta en "Always Free" (no la pases a Pay As You Go) para que nunca pueda cobrarte.

1. Crea una cuenta en Oracle Cloud (Always Free).
2. Crea una instancia: imagen **Ubuntu 24.04**, forma **VM.Standard.A1.Flex** con **2 OCPU y 12 GB** de RAM y disco de arranque de **100 GB**. Es el máximo gratis desde junio de 2026; no pongas más o te cobran. Guarda la clave SSH que te da.
3. En la red de la instancia (Subnet > Security List) añade reglas de entrada TCP para los puertos **80** y **443** desde `0.0.0.0/0`.
4. En [duckdns.org](https://www.duckdns.org) entra con Google y crea un subdominio, por ejemplo `micrm.duckdns.org`. Copia tu token (no lo compartas).
5. En GitHub crea un token de solo lectura para este repo (Settings > Developer settings > Fine-grained tokens > Contents: Read).
6. Conéctate a la instancia por SSH y ejecuta:

```bash
git clone https://github.com/samuelcoronado411-cmyk/twenty.git   # usuario: samuelcoronado411-cmyk, contraseña: el token
sudo bash twenty/packages/twenty-docker/crowned/install.sh
```

El instalador te pide el dominio y el token de DuckDNS, instala Docker, construye el CRM en el propio servidor (1 a 2 horas), lo arranca con HTTPS y deja DuckDNS actualizándose solo.

## Opción con VPS de pago

Cualquier VPS Ubuntu con 4 GB de RAM o más y un dominio propio sirve. Puedes usar el mismo `install.sh` (deja vacío el token de DuckDNS y apunta tu dominio a la IP del VPS), o construir la imagen con el workflow manual **Crowned CRM image** y seguir estos pasos:

### 1. Imagen

Lanza el workflow **Crowned CRM image** (Actions > Run workflow). Sube la imagen a `ghcr.io/samuelcoronado411-cmyk/crowned-crm:latest`. Para descargarla en el VPS crea un token con permiso `read:packages`.

### 2. Dominio

Registro `A` de `crm` apuntando a la IP del VPS.

### 3. Instalar

```bash
curl -fsSL https://get.docker.com | sh
mkdir -p ~/crowned && cd ~/crowned
# copia aquí docker-compose.yml, Caddyfile, .env.example y setup-crowned-crm.mjs de esta carpeta
cp .env.example .env
nano .env   # CRM_DOMAIN, SERVER_URL, PG_DATABASE_PASSWORD (openssl rand -hex 32), ENCRYPTION_KEY (openssl rand -base64 32)
echo TU_TOKEN | docker login ghcr.io -u samuelcoronado411-cmyk --password-stdin
docker compose up -d
```

## Crear el modelo de datos de Crowned

1. Abre el CRM, crea tu cuenta y ve a Settings > APIs & Webhooks > crea una API key con rol Admin.
2. En el servidor: `sudo bash /opt/crowned/setup.sh` (si usaste `install.sh`) y pega la key cuando la pida. Sin `install.sh`: `CRM_URL=https://tu-dominio CRM_API_KEY=... node setup-crowned-crm.mjs` con Node 18+.

Crea esto (se puede correr varias veces sin duplicar nada):

| Dónde | Qué |
| --- | --- |
| Personas (leads) | Estado del lead, Fuente, Instagram, Campaña (UTM) |
| Webinars | Fecha y hora, Link |
| Registrados al webinar | Email, Teléfono, Asistencia, Fuente, Registrado el, Webinar, Lead |
| Pagos (cash collected) | Monto, Fecha de pago, Método, Estado, Cliente, Venta |
| Oportunidades (pipeline) | Etapas: Nuevo lead, Llamada agendada, Llamada hecha, Oferta enviada, Ganado, Perdido |

## Conectar el dashboard de tracking

El dashboard lee el CRM con una API key (créala igual que arriba, mejor con un rol de solo lectura).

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
cd /opt/crowned   # o la carpeta donde esté tu docker-compose.yml
docker compose exec db pg_dump -U postgres default | gzip > backup-$(date +%F).sql.gz
```

## Actualizar

Con `install.sh`: `cd twenty && git pull && sudo bash packages/twenty-docker/crowned/install.sh` (no toca tus datos ni tu `.env`). Con la imagen de GHCR: `docker compose pull && docker compose up -d`.

## Licencia

Twenty es AGPL-3.0 (con partes bajo licencia comercial de Twenty, marcadas `/* @license Enterprise */`). Si das acceso al CRM a otras personas por internet (clientes, equipo), la AGPL te obliga a ofrecerles el código fuente de tu versión modificada. Mantener este fork disponible para ellos cumple con eso.
