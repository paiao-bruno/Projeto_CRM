#!/usr/bin/env node
/**
 * Valida presença e formato mínimo das variáveis de produção sem imprimir valores.
 */
const required = [
  "NODE_ENV",
  "APP_URL",
  "DATABASE_URL",
  "POSTGRES_USER",
  "POSTGRES_PASSWORD",
  "POSTGRES_DB",
  "JWT_ACCESS_SECRET",
  "APP_ENCRYPTION_KEY",
];

const missing = [];
const invalid = [];

for (const key of required) {
  const value = process.env[key]?.trim() ?? "";
  if (!value) {
    missing.push(key);
    continue;
  }
  if (key === "NODE_ENV" && value !== "production") invalid.push("NODE_ENV deve ser production");
  if (key === "JWT_ACCESS_SECRET" && value.length < 32) invalid.push("JWT_ACCESS_SECRET curto");
  if (key === "APP_ENCRYPTION_KEY") {
    try {
      const buf = Buffer.from(value, "base64");
      if (buf.length !== 32) invalid.push("APP_ENCRYPTION_KEY deve decodificar 32 bytes");
    } catch {
      invalid.push("APP_ENCRYPTION_KEY inválida");
    }
  }
  if (key === "DATABASE_URL" && !value.startsWith("postgres")) invalid.push("DATABASE_URL");
  if (key === "APP_URL" && !/^https?:\/\//.test(value)) invalid.push("APP_URL");
}

if (process.env.DATABASE_URL?.includes("localhost") && process.env.NODE_ENV === "production") {
  invalid.push("DATABASE_URL não deve usar localhost dentro dos containers (use o host postgres)");
}

if (missing.length || invalid.length) {
  console.error(
    JSON.stringify({ ok: false, missing, invalid }, null, 2),
  );
  process.exit(1);
}

console.log(JSON.stringify({ ok: true, checked: required.length, redisConfigured: Boolean(process.env.REDIS_PASSWORD) }));
