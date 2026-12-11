#!/usr/bin/env node
/**
 * Atualiza somente o nome de exibição da organização de referência (slug fibra-plus)
 * quando o valor atual é "Fibra Plus ISP" ou "Web+ Internet" (marca indevida no cadastro).
 * Destino: Web+. Idempotente. Não altera ID, slug nem vínculos.
 * Recusa hosts que não sejam loopback. Não imprime a URL de conexão.
 */
import { Client } from "pg";
import { parseDatabaseTarget } from "./lib/disposable-db.mjs";

const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "::1"]);
const EXPECTED_SLUG = "fibra-plus";
const EXPECTED_PREVIOUS = ["Fibra Plus ISP", "Web+ Internet"];
const NEXT_NAME = "Web+";

function databaseUrl(env = process.env) {
  return env.DATABASE_URL ?? "postgresql://crm:crm@localhost:5432/isp_crm?schema=public";
}

export const REFERENCE_ORG_NEXT_NAME = NEXT_NAME;
export const REFERENCE_ORG_PREVIOUS_NAMES = EXPECTED_PREVIOUS;

export function assertLocalHost(connectionString) {
  const target = parseDatabaseTarget(connectionString);
  if (!LOCAL_HOSTS.has(target.host)) {
    throw new Error(`Recusado: host não é loopback (${target.host}).`);
  }
  return target;
}

export async function renameReferenceOrgDisplayName(client) {
  const found = await client.query(
    `SELECT id, name, slug FROM "Tenant" WHERE slug = $1 LIMIT 2`,
    [EXPECTED_SLUG],
  );
  if (found.rowCount === 0) {
    return { status: "missing", message: "Organização fibra-plus não encontrada." };
  }
  if (found.rowCount > 1) {
    return { status: "ambiguous", message: "Mais de um registro com o slug esperado." };
  }
  const row = found.rows[0];
  if (row.name === NEXT_NAME) {
    return { status: "already", id: row.id, slug: row.slug, name: row.name };
  }
  if (!EXPECTED_PREVIOUS.includes(row.name)) {
    return {
      status: "skipped",
      id: row.id,
      slug: row.slug,
      message: "Nome atual não é o esperado; não alterar por aproximação.",
    };
  }
  const updated = await client.query(
    `UPDATE "Tenant" SET name = $1, "updatedAt" = NOW() WHERE id = $2 AND slug = $3 AND name = ANY($4::text[]) RETURNING id, name, slug`,
    [NEXT_NAME, row.id, EXPECTED_SLUG, EXPECTED_PREVIOUS],
  );
  if (updated.rowCount !== 1) {
    return { status: "conflict", message: "Nenhuma linha atualizada (corrida ou nome alterado)." };
  }
  return { status: "updated", id: updated.rows[0].id, slug: updated.rows[0].slug, name: updated.rows[0].name };
}

async function main() {
  const url = databaseUrl();
  assertLocalHost(url);
  const client = new Client({ connectionString: url });
  await client.connect();
  try {
    const result = await renameReferenceOrgDisplayName(client);
    const { id, ...safe } = result;
    console.log(JSON.stringify({ ...safe, id: id ? "[presente]" : undefined }));
    if (result.status === "updated" || result.status === "already") process.exitCode = 0;
    else process.exitCode = result.status === "missing" || result.status === "skipped" ? 0 : 1;
  } finally {
    await client.end();
  }
}

const isDirect = import.meta.url === `file://${process.argv[1]}`;
if (isDirect) {
  main().catch((error) => {
    console.error(error instanceof Error ? error.message : "Falha na atualização do nome.");
    process.exit(1);
  });
}
