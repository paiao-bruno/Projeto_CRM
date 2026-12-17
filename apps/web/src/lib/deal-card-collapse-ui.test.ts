import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, it } from "node:test";

const root = process.cwd();
const read = (rel: string) => readFileSync(join(root, rel), "utf8");

describe("Cartões Kanban expansíveis — Funil de Vendas", () => {
  it("recolhe apenas oportunidades de vendas, por id, com Chevron independente do arraste", () => {
    const card = read("src/components/sales-funnel/deal-card.tsx");
    const workspace = read("src/components/sales-funnel/funnel-workspace.tsx");
    assert.match(card, /SalesDealCollapseProvider/);
    assert.match(card, /resolvedKind === "sales"/);
    assert.match(card, /isCollapsed: \(id: string\) => ids\.has\(id\)/);
    assert.match(card, /aria-label="Recolher cartão"/);
    assert.match(card, /aria-label="Expandir cartão"/);
    assert.match(card, /ChevronUp/);
    assert.match(card, /ChevronDown/);
    assert.match(card, /onPointerDown=\{\(event\) => event\.stopPropagation\(\)\}/);
    assert.match(workspace, /SalesDealCollapseProvider/);
    assert.doesNotMatch(card, /Expandir tudo/);
    assert.doesNotMatch(card, /Recolher tudo/);
  });

  it("não aplica recolhimento à Régua de Cobranças", () => {
    const card = read("src/components/sales-funnel/deal-card.tsx");
    assert.match(card, /const collapsible = resolvedKind === "sales"/);
    assert.match(card, /collapsed = Boolean\(collapsible && collapse\?\.isCollapsed\(deal\.id\)\)/);
  });
});
