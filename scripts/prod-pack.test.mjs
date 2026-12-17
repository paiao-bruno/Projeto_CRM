import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, it } from "node:test";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");

function read(rel) {
  return readFileSync(join(root, rel), "utf8");
}

describe("pacote de produção Docker", () => {
  it("não usa next/npm run dev no Dockerfile nem no compose de produção", () => {
    const dockerfile = read("Dockerfile");
    const compose = read("docker-compose.prod.yml");
    assert.match(dockerfile, /FROM node:22\.21\.1-bookworm-slim/);
    assert.match(dockerfile, /FROM runtime AS web/);
    assert.match(dockerfile, /FROM runtime AS worker/);
    assert.match(dockerfile, /FROM runtime AS migrate/);
    assert.match(dockerfile, /next", "start"/);
    assert.match(dockerfile, /outbox-worker\.mjs/);
    assert.match(dockerfile, /prisma", "migrate", "deploy"/);
    assert.doesNotMatch(dockerfile, /next dev/);
    assert.doesNotMatch(dockerfile, /npm run dev/);
    assert.doesNotMatch(dockerfile, /\bnext\s+dev\b/);
    assert.doesNotMatch(compose, /npm run dev/);
    assert.doesNotMatch(compose, /next dev/);
  });

  it("isola postgres/redis da internet e não reutiliza container_name de desenvolvimento", () => {
    const compose = read("docker-compose.prod.yml");
    const dev = read("docker-compose.yml");
    assert.match(dev, /container_name: isp-crm-postgres/);
    assert.doesNotMatch(compose, /container_name:/);
    assert.doesNotMatch(compose, /5432:5432/);
    assert.doesNotMatch(compose, /6379:6379/);
    assert.match(compose, /127\.0\.0\.1:\$\{WEB_HOST_PORT:-3000\}:3000/);
    assert.match(compose, /vertice_pgdata/);
    assert.match(compose, /appendonly/);
    assert.match(compose, /noeviction/);
    assert.match(compose, /target: web/);
    assert.match(compose, /target: worker/);
    assert.match(compose, /target: migrate/);
    assert.match(compose, /condition: service_healthy/);
    assert.match(compose, /service_completed_successfully/);
    assert.match(compose, /pgvector\/pgvector:pg16/);
    assert.match(compose, /redis:7\.4\.2-alpine/);
  });

  it("dockerignore exclui segredos e node_modules do host", () => {
    const ignore = read(".dockerignore");
    assert.match(ignore, /\.env/);
    assert.match(ignore, /node_modules/);
    assert.match(ignore, /\.jwt-secret\.local/);
  });

  it("exemplos de ambiente não embutem senha de produção e separam isolado", () => {
    const prod = read(".env.production.example");
    const iso = read(".env.production.isolated.example");
    assert.match(prod, /GERAR_/);
    assert.match(prod, /DATABASE_URL=postgresql:\/\/vertice:GERAR_SENHA_FORTE@postgres/);
    assert.doesNotMatch(prod, /crm:crm@localhost:5432\/isp_crm/);
    assert.match(iso, /vertice-prod-iso/);
    assert.match(iso, /WEB_HOST_PORT=13000/);
    assert.match(iso, /isolated-only/);
  });

  it("artefatos de apoio existem", () => {
    assert.equal(existsSync(join(root, "scripts/worker-health.mjs")), true);
    assert.equal(existsSync(join(root, "scripts/prod-env-check.mjs")), true);
    assert.equal(existsSync(join(root, "docs/vertice/08-producao-vps-hostinger.md")), true);
  });
});
