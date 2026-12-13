# syntax=docker/dockerfile:1.7
# Imagen de la API de AyniSafe (cambio despliegue-aws, design.md D6). Dos destinos:
#   api    -> proceso HTTP en produccion (solo dependencias de ejecucion, usuario no root)
#   tareas -> migraciones, catalogo territorial, administrador y siembra (prisma CLI, tsx y scripts)
# Ningun secreto entra en la imagen: la configuracion llega como variables de entorno al ejecutar.
# Construccion (desde apps/api):  docker build --target api -t aynisafe-api .
#                                 docker build --target tareas -t aynisafe-tareas .

ARG NODE_IMAGE=node:24-bookworm-slim

# --- Dependencias completas y compilacion ------------------------------------------------------------
FROM ${NODE_IMAGE} AS compilacion
WORKDIR /app
ENV NODE_ENV=development
COPY package.json package-lock.json ./
COPY prisma ./prisma
COPY prisma.config.ts ./
# tsconfig.json va ANTES de `npm ci`: el postinstall ejecuta `prisma generate` (cliente en src/generated) y
# Prisma deduce de él la extensión de los imports. Sin tsconfig genera `./internal/class.ts`, que el
# JavaScript compilado no encuentra al arrancar.
COPY tsconfig.json ./
RUN npm ci --no-audit --no-fund
COPY src ./src
RUN npm run build

# --- Tareas de operacion -----------------------------------------------------------------------------
FROM ${NODE_IMAGE} AS tareas
WORKDIR /app
ENV NODE_ENV=production
COPY --from=compilacion /app/node_modules ./node_modules
COPY --from=compilacion /app/src ./src
COPY --from=compilacion /app/dist ./dist
COPY package.json package-lock.json tsconfig.json prisma.config.ts ./
COPY prisma ./prisma
COPY scripts ./scripts
COPY data ./data
COPY assets ./assets
USER node
# Por defecto aplica las migraciones pendientes; otras tareas se pasan como comando (npm run ...).
CMD ["npx", "prisma", "migrate", "deploy"]

# --- Dependencias de ejecucion -----------------------------------------------------------------------
FROM ${NODE_IMAGE} AS dependencias
WORKDIR /app
COPY package.json package-lock.json ./
# Sin scripts: el postinstall necesita el CLI de Prisma (dependencia de desarrollo); el cliente generado
# ya esta compilado en dist/generated.
RUN npm ci --omit=dev --ignore-scripts --no-audit --no-fund

# --- API --------------------------------------------------------------------------------------------
FROM ${NODE_IMAGE} AS api
WORKDIR /app
ENV NODE_ENV=production \
    PORT=3000
COPY --from=dependencias /app/node_modules ./node_modules
COPY --from=compilacion /app/dist ./dist
COPY package.json ./
COPY assets ./assets
USER node
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=40s --retries=3 \
  CMD ["node", "-e", "fetch('http://127.0.0.1:'+(process.env.PORT||3000)+'/api/v1/salud').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"]
CMD ["node", "dist/main.js"]
