# Imagen del gateway. Pensada para Easypanel, pero sirve en cualquier sitio
# que sepa construir un Dockerfile.
#
# Dos etapas: una compila, otra ejecuta. Así la imagen final no arrastra el
# código fuente ni las herramientas de compilación.

# ---------------------------------------------------------------------------
# 1. Compilación
# ---------------------------------------------------------------------------
FROM node:22-slim AS builder

# Prisma necesita openssl para su motor de consultas.
RUN apt-get update -y && apt-get install -y --no-install-recommends openssl \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app

# Primero solo los manifiestos: si no cambian, Docker reutiliza la capa de
# npm install y la construcción es mucho más rápida.
COPY package*.json ./
RUN npm ci

# El cliente de Prisma se genera a partir del esquema, así que va antes del
# build: el código lo importa al compilar.
COPY prisma ./prisma
RUN npx prisma generate

COPY . .

# DATABASE_URL de mentira: `next build` importa módulos que crean el cliente
# de Prisma, y este exige que la variable exista aunque no se conecte a nada.
# La de verdad llega en tiempo de ejecución.
ENV DATABASE_URL="postgresql://build:build@localhost:5432/build"
ENV NEXT_TELEMETRY_DISABLED=1
RUN npm run build

# ---------------------------------------------------------------------------
# 2. Ejecución
# ---------------------------------------------------------------------------
FROM node:22-slim AS runner

RUN apt-get update -y && apt-get install -y --no-install-recommends openssl \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app
ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1
ENV PORT=3000

# Se copian las dependencias ya instaladas en lugar de reinstalar: incluye el
# CLI de Prisma, que hace falta para aplicar el esquema al arrancar.
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/.next ./.next
COPY --from=builder /app/prisma ./prisma
COPY --from=builder /app/package.json ./package.json

# public/ lleva los instaladores de la app de escritorio, que el panel ofrece
# para descargar. Sin esta línea la descarga daría 404 en producción aunque
# funcionara en local.
COPY --from=builder /app/public ./public

# La documentación se lee del disco en tiempo de ejecución (src/lib/docs.ts).
# Sin esta línea, el visor del panel saldría vacío.
COPY --from=builder /app/docs ./docs

# Al arrancar se aplica el esquema a la base de datos: así un despliegue que
# cambie el modelo no obliga a entrar a la consola a mano.
COPY --from=builder /app/docker-entrypoint.sh ./docker-entrypoint.sh
RUN chmod +x ./docker-entrypoint.sh

# Carpeta para el volumen persistente (AGENT_FILES_DIR=/data/archivos-agente).
# Se crea aquí con dueño `node`: si no, Docker monta el volumen como root y el
# agente no podría escribir en él.
RUN mkdir -p /data/archivos-agente

# Usuario sin privilegios: si algo se cuela, no lo hace como root.
RUN chown -R node:node /app /data
USER node

EXPOSE 3000

CMD ["./docker-entrypoint.sh"]
