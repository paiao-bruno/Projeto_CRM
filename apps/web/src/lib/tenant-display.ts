/**
 * Nome institucional de apresentação.
 * A marca do produto permanece Web+ Internet; o cadastro da organização de referência é Web+.
 * Mapeia apenas o nome legado conhecido, sem alterar IDs, slugs ou outros tenants.
 */
const LEGACY_TENANT_DISPLAY_NAMES: Record<string, string> = {
  "Fibra Plus ISP": "Web+",
};

export function displayTenantName(name: string | null | undefined): string {
  const trimmed = name?.trim() ?? "";
  return LEGACY_TENANT_DISPLAY_NAMES[trimmed] ?? trimmed;
}
