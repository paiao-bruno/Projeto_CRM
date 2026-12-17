import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, it } from "node:test";

const root = process.cwd();

describe("Régua de Cobranças vs Funil de Vendas", () => {
  it("páginas usam o mesmo workspace com kind explícito", () => {
    const sales = readFileSync(join(root, "src/app/(app)/sales-funnel/page.tsx"), "utf8");
    const billing = readFileSync(join(root, "src/app/(app)/billing-collection/page.tsx"), "utf8");
    assert.match(sales, /kind="sales"/);
    assert.match(billing, /kind="billing"/);
    assert.match(sales, /FunnelWorkspace/);
    assert.match(billing, /FunnelWorkspace/);
  });

  it("cobrança omite campanha/origem; vendas preserva os campos", () => {
    const dialog = readFileSync(join(root, "src/components/sales-funnel/deal-dialog.tsx"), "utf8");
    const card = readFileSync(join(root, "src/components/sales-funnel/deal-card.tsx"), "utf8");
    const workspace = readFileSync(join(root, "src/components/sales-funnel/funnel-workspace.tsx"), "utf8");
    const service = readFileSync(join(root, "src/server/sales-funnel.ts"), "utf8");
    assert.match(dialog, /useResolvedFunnelBoardKind/);
    assert.match(dialog, /showsCommercialAttribution\(resolvedKind\)/);
    assert.match(dialog, /commercialAttributionPayload\(/)
    assert.match(dialog, /copy\.nameLabel/);
    assert.match(dialog, /BILLING_COLLECTION_STAGES/);
    assert.match(card, /showsCommercialAttribution\(resolvedKind\)/);
    assert.match(workspace, /kind=\{kind\}/);
    assert.match(workspace, /commercialFields \? async/);
    assert.match(service, /kind === "billing" \? null/);
    assert.match(service, /BILLING_COLLECTION_PIPELINE_NAME/);
    assert.match(service, /BILLING_COLLECTION_STAGES/);
    assert.doesNotMatch(dialog, /Nome do potencial cliente/);
    assert.match(dialog, /resolvedKind === "billing"/);
    assert.match(dialog, /Excluir oportunidade permanentemente\?/);
    assert.match(dialog, /Excluir cartão definitivamente\?/);
    assert.match(dialog, /Excluir cartão/);
    assert.match(workspace, /\/sales-funnel\/deals\/\$\{deal\.id\}\?board=billing/);
    assert.doesNotMatch(workspace, /label: "Valor estimado"/);
  });
});
