# Imagem de produção do site único Vértice (Next.js) e do worker de outbox.
# Tags fixas: não usar node:latest. Prisma 7 + Next 15 exigem Node 20+.
# Targets: web | worker | migrate

FROM node:22.21.1-bookworm-slim AS base
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1 \
    NODE_ENV=production
RUN apt-get update \
  && apt-get install -y --no-install-recommends openssl ca-certificates \
  && rm -rf /var/lib/apt/lists/*

FROM base AS deps
COPY package.json package-lock.json ./
COPY apps/web/package.json apps/web/package.json
COPY apps/api/package.json apps/api/package.json
# ts-node permanece (devDependency de apps/web): o worker de produção executa TypeScript via scripts/outbox-worker.mjs.
RUN npm ci

FROM deps AS build
COPY prisma ./prisma
COPY prisma.config.ts ./
COPY shared ./shared
COPY scripts ./scripts
COPY apps/web ./apps/web
RUN npx prisma generate --schema prisma/schema.prisma
# Flags NEXT_PUBLIC_* entram no bundle neste passo.
ARG NEXT_PUBLIC_ENABLE_FLOWS=false
ARG NEXT_PUBLIC_ENABLE_SCHEDULE=false
ARG NEXT_PUBLIC_ENABLE_TEAM_CHAT=false
ENV NEXT_PUBLIC_ENABLE_FLOWS=$NEXT_PUBLIC_ENABLE_FLOWS \
    NEXT_PUBLIC_ENABLE_SCHEDULE=$NEXT_PUBLIC_ENABLE_SCHEDULE \
    NEXT_PUBLIC_ENABLE_TEAM_CHAT=$NEXT_PUBLIC_ENABLE_TEAM_CHAT
RUN npm run build -w apps/web

FROM base AS runtime
ENV PORT=3000 \
    HOSTNAME=0.0.0.0
# node_modules vem do estágio build (já com `prisma generate`), não do host Windows.
COPY --from=build --chown=node:node /app/node_modules ./node_modules
COPY --from=build --chown=node:node /app/package.json /app/package-lock.json ./
COPY --from=build --chown=node:node /app/apps/web/package.json ./apps/web/package.json
COPY --from=build --chown=node:node /app/prisma ./prisma
COPY --from=build --chown=node:node /app/prisma.config.ts ./
COPY --from=build --chown=node:node /app/shared ./shared
COPY --from=build --chown=node:node /app/scripts ./scripts
COPY --from=build --chown=node:node /app/apps/web ./apps/web
USER node

FROM runtime AS web
WORKDIR /app/apps/web
EXPOSE 3000
HEALTHCHECK --interval=20s --timeout=5s --start-period=40s --retries=5 \
  CMD ["node", "-e", "fetch('http://127.0.0.1:3000/api/health').then((r)=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"]
# next start (nunca o servidor de desenvolvimento). Binário direto evita shell extra.
CMD ["node", "../../node_modules/next/dist/bin/next", "start", "-H", "0.0.0.0", "-p", "3000"]

FROM runtime AS worker
WORKDIR /app
HEALTHCHECK --interval=20s --timeout=8s --start-period=45s --retries=5 \
  CMD ["node", "scripts/worker-health.mjs"]
STOPSIGNAL SIGTERM
CMD ["node", "scripts/outbox-worker.mjs"]

FROM runtime AS migrate
WORKDIR /app
USER node
CMD ["./node_modules/.bin/prisma", "migrate", "deploy", "--schema", "prisma/schema.prisma"]
