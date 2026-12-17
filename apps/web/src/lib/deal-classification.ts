export const DEAL_CLIENT_TYPES = ["Pessoa Jurídica", "Pessoa Física"] as const;
export const DEAL_CONTACT_TYPES = ["Receptivo", "Ativo"] as const;

export type DealClientType = (typeof DEAL_CLIENT_TYPES)[number];
export type DealContactType = (typeof DEAL_CONTACT_TYPES)[number];

const CLIENT_SET = new Set<string>(DEAL_CLIENT_TYPES);
const CONTACT_SET = new Set<string>(DEAL_CONTACT_TYPES);

export function normalizeDealText(value: unknown): string | null {
  if (value === undefined || value === null) return null;
  const trimmed = String(value).trim();
  return trimmed ? trimmed : null;
}

export function isAllowedClientType(value: string | null | undefined) {
  return Boolean(value && CLIENT_SET.has(value));
}

export function isAllowedContactType(value: string | null | undefined) {
  return Boolean(value && CONTACT_SET.has(value));
}

export function isLegacyClassification(value: string | null | undefined, allowed: ReadonlySet<string> | readonly string[]) {
  if (!value) return false;
  const set = allowed instanceof Set ? allowed : new Set(allowed);
  return !set.has(value);
}

export type ClassificationWrite =
  | { status: "omit" }
  | { status: "ok"; value: string | null }
  | { status: "reject"; message: string };

/**
 * Escrita manual: novos valores só nas opções canônicas.
 * Preserva texto legado se for exatamente o já gravado no mesmo registro.
 */
export function resolveClassificationWrite(
  incoming: unknown,
  existing: string | null | undefined,
  allowed: readonly string[],
  fieldLabel: string,
): ClassificationWrite {
  if (incoming === undefined) return { status: "omit" };
  const normalized = normalizeDealText(incoming);
  const current = existing ?? null;
  if (normalized === current) return { status: "ok", value: current };
  if (normalized === null) return { status: "ok", value: null };
  if (allowed.includes(normalized)) return { status: "ok", value: normalized };
  return {
    status: "reject",
    message: `${fieldLabel} deve ser uma das opções: ${allowed.join("; ")}.`,
  };
}

export function resolveClientTypeWrite(incoming: unknown, existing?: string | null) {
  return resolveClassificationWrite(incoming, existing, DEAL_CLIENT_TYPES, "Tipo de cliente");
}

export function resolveContactTypeWrite(incoming: unknown, existing?: string | null) {
  return resolveClassificationWrite(incoming, existing, DEAL_CONTACT_TYPES, "Tipo de contato");
}
