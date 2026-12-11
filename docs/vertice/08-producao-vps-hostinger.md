# Preparação de produção — VPS Hostinger (Docker Compose)

Este guia descreve o **pacote local** para futura hospedagem. Não publica na Hostinger, não altera DNS e não aplica migrations no banco de históricos.

## Inventário (código real)

| Papel | Arquivo / entrypoint | Comando atual | Produção | Dependências | Armazenamento |
|---|---|---|---|---|---|
| Web Next.js 15 | `apps/web` (`next start`) | `npm run dev` / `npm run start` | Target Docker `web` | PostgreSQL, JWT, cifra | Sem volume de uploads no código atual |
| Worker outbox + tick SGP | `scripts/outbox-worker.mjs` → `src/server/outbox/worker-main.ts` | `npm run worker` (também junto em `start:site`) | Target `worker`, processo separado | PostgreSQL | Heartbeat `WorkerHeartbeat`; fila `OutboundDelivery` no Postgres |
| Migrations | `prisma migrate deploy` | `npm run db:migrate:deploy` (também o `dev` aplica) | Serviço oneshot `migrate` | PostgreSQL | `prisma/migrations` |
| PostgreSQL 16 + pgvector | `docker-compose.yml` serviço `postgres` | porta **5432** publicada no host | `docker-compose.prod.yml` **sem** porta pública | Volume `vertice_pgdata` | `/var/lib/postgresql/data` |
| Redis | `docker-compose.yml` perfil `legacy` | **não usado** pelo site único (fila/tempo real = PostgreSQL) | Serviço `redis` AOF + `noeviction`, sem porta pública; web/worker **não** dependem dele | Volume `vertice_redis` | `/data` |
| Nest legado | `apps/api` | `npm run dev:legacy-api` | Fora deste Compose | — | — |

Scripts que **também** migram, coletam SGP ou disparam efeitos — **não executar cegamente**: `npm run dev` (`db:migrate:deploy` + worker), `homologate:sgp`, `provision:sgp-churn`, `db:migrate:reset`, `start:site` (web+worker no mesmo comando).

## Pré-requisitos

- Docker Engine 24+ e Compose v2
- Node 20+ no host só se for build sem Docker; a imagem usa `node:22.21.1-bookworm-slim`
- PostgreSQL **16** com `pgvector` (mesma major do compose de desenvolvimento)
- Reverse proxy no **host** (Nginx/Caddy) apontando para `127.0.0.1:${WEB_HOST_PORT:-3000}`

## Arquivos a transferir / a excluir

**Incluir:** `Dockerfile`, `.dockerignore`, `docker-compose.prod.yml`, `package.json`, `package-lock.json`, `apps/web`, `apps/api/package.json` (workspace), `prisma/`, `prisma.config.ts`, `scripts/`, `shared/`.

**Não incluir:** `.env`, `.env.production`, dumps, `node_modules`, `.next`, `apps/web/.jwt-secret.local`, `apps/web/.secret-box.local`, backups SGP, `storage/` local.

Copiar `node_modules` ou `.next` do Windows para Linux **não** é suportado.

## Variáveis

1. Copie `.env.production.example` → `.env.production` na VPS (fora do Git).
2. Gere `JWT_ACCESS_SECRET` (≥32), `APP_ENCRYPTION_KEY` (base64 de 32 bytes) e senhas de Postgres/Redis.
3. Se já existem credenciais cifradas, **reutilize** `APP_ENCRYPTION_KEY` / `ENCRYPTION_KEY` atuais. Não gere chave nova em silêncio.
4. `NEXT_PUBLIC_*` entra no **build**. Mudar flag pública exige rebuild da imagem `web`.
5. `REDIS_URL` **não** é lida pela aplicação atual. Redis no Compose é capacidade opcional/legado, não cache da sessão.

Validar sem imprimir segredos:

```bash
set -a && source .env.production && set +a
node scripts/prod-env-check.mjs
```

## Comandos (Compose)

Projeto Compose **diferente** de `isp-crm-postgres` (`container_name` do desenvolvimento).

Isolado nesta máquina (não use a DATABASE_URL de históricos):

```bash
cp .env.production.isolated.example .env.production.isolated
docker compose --env-file .env.production.isolated -p vertice-prod-iso -f docker-compose.prod.yml config >/dev/null
docker compose --env-file .env.production.isolated -p vertice-prod-iso -f docker-compose.prod.yml build
docker compose --env-file .env.production.isolated -p vertice-prod-iso -f docker-compose.prod.yml up -d
docker compose -p vertice-prod-iso -f docker-compose.prod.yml ps
docker compose -p vertice-prod-iso -f docker-compose.prod.yml logs --tail=80 web worker migrate
curl -sS http://127.0.0.1:13000/api/health
docker compose -p vertice-prod-iso -f docker-compose.prod.yml down   # sem -v: preserva volumes iso
```

Produção futura na VPS:

```bash
docker compose --env-file .env.production -p vertice-prod -f docker-compose.prod.yml build
docker compose --env-file .env.production -p vertice-prod -f docker-compose.prod.yml up -d
```

Parada: `docker compose -p vertice-prod -f docker-compose.prod.yml down` (**nunca** `down -v` em dados reais).

Atualizar imagens sem apagar volumes: `build` + `up -d`. Rollback de schema: só se houver migration reversível; migrations Prisma desta branch incluem `deal_payment_set_null` (coluna opcional). Não marcar migrations como aplicadas à mão.

## Migrations

O serviço `migrate` corre **uma vez** por `up` e deve terminar com sucesso antes de web/worker. Comando: `npx prisma migrate deploy --schema prisma/schema.prisma` (CLI do lockfile, não `latest`).

Não usar `migrate dev`, `db push` nem `db:migrate:reset` em produção.

Banco preexistente sem histórico `_prisma_migrations` compatível: **não** aplicar às cegas; conferir `npm run db:migrate:status` num clone isolado restaurado de backup.

## Worker

Processo separado (`scripts/outbox-worker.mjs`, ts-node da imagem). Heartbeat em `WorkerHeartbeat` (`name=outbox`). Healthcheck consulta esse registro; **não** prova envio WhatsApp/SGP.

Não iniciar segundo worker contra a mesma fila (`OutboundDelivery`). `start:site` no host **e** o container `worker` juntos duplicariam o consumo.

Tick SGP (`tickSgpChurn`) só tenta integração se houver credenciais no banco. Validação isolada não deve ter App/Token reais.

## Redis

Diagnóstico: o site único **não** usa Redis (comentário em `docker-compose.yml`; tempo real usa PostgreSQL). O serviço existe com AOF `everysec` e `noeviction` para não descartar dados se passar a ser usado. Web/worker não esperam Redis saudável para subir.

## Backup / restore (somente volumes de teste isolados)

```bash
docker compose -p vertice-prod-iso -f docker-compose.prod.yml exec -T postgres \
  pg_dump -U vertice_iso -d vertice_iso --no-owner > /tmp/vertice-iso-dump.sql
# restore em outro Postgres isolado, nunca no volume isp-crm-postgres
```

Não copiar o diretório físico `pgdata` com o processo no ar.

## Bootstrap admin

`node scripts/bootstrap-production.mjs` com `BOOTSTRAP_*` — idempotente, senha forte, **sem** seed demo. `bootstrap:web-only` é recusado quando `NODE_ENV=production`.

## HTTPS / DNS (etapa posterior)

`APP_URL` deve ser `https://domínio`. Cookies/sessão e webhooks `/api/webhooks/inbound/:integrationId` dependem do domínio real. Localhost **não** homologa DNS, certificado nem callbacks Meta/WhatsApp.

Proxy: `X-Forwarded-Proto`, `Host`, timeouts longos para SSE (`/api/realtime/stream`). Não expor 5432/6379.

## Roteiro de migração dos dados atuais (não executar agora)

1. Conferir major Postgres 16, `prisma migrate status` e dados a preservar.
2. `pg_dump` consistente; guardar chaves `APP_ENCRYPTION_KEY` / `ENCRYPTION_KEY`.
3. Restaurar o dump num destino isolado e aplicar só migrations pendentes.
4. Parar escritas e **um único** worker na fonte antiga.
5. Não ligar worker local e VPS na mesma fila.
6. Validar login, Funil, Campanhas, Dashboard e `/api/health` antes de DNS.

## Gate

SQL remoto SGP 1A permanece **NO-GO**. Sem coleta integral, disparos ou credenciais Hostinger nesta etapa.
