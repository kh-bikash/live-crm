# Single-image deployment: the API serves the built SPA and the websocket from
# one origin, so there is exactly one service and one URL to configure.

FROM node:22-slim AS web-build
WORKDIR /app/web
COPY web/package*.json ./
RUN npm ci
COPY web/ ./
RUN npm run build

FROM node:22-slim AS runtime
RUN apt-get update && apt-get install -y --no-install-recommends openssl \
    && rm -rf /var/lib/apt/lists/*
WORKDIR /app

COPY server/package*.json ./server/
RUN npm ci --prefix server --omit=dev

COPY server/ ./server/
RUN npx --prefix server prisma generate --schema server/prisma/schema.prisma

COPY --from=web-build /app/web/dist ./web/dist

# SQLite lives on a mounted volume so data survives restarts.
ENV NODE_ENV=production \
    DATABASE_URL="file:/data/live-crm.db" \
    PORT=4000
VOLUME /data
EXPOSE 4000

WORKDIR /app/server
CMD ["npm", "run", "start:prod"]
