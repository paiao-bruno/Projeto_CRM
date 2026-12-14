import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, it } from "node:test";

const root = process.cwd();
const read = (rel: string) => readFileSync(join(root, rel), "utf8");

describe("identidade Web+ Internet e Funil", () => {
  it("marca ativa não permanece como Vértice nas superfícies de apresentação", () => {
    const brand = read("src/lib/brand.ts");
    assert.match(brand, /name: "Web\+ Internet"/);
    assert.doesNotMatch(brand, /Vértice/);
    const shell = read("src/components/app-shell.tsx");
    assert.match(shell, /BRAND\.name/);
    assert.match(shell, /displayTenantName/);
    assert.match(shell, /SidebarNav/);
  });

  it("funil de vendas não apresenta valor estimado nas superfícies abrangidas", () => {
    const dialog = read("src/components/sales-funnel/deal-dialog.tsx");
    const card = read("src/components/sales-funnel/deal-card.tsx");
    const workspace = read("src/components/sales-funnel/funnel-workspace.tsx");
    const metrics = read("src/components/sales-funnel/metrics-panel.tsx");
    assert.match(dialog, /\{resolvedKind === "billing" \? \(/);
    assert.match(dialog, /DEAL_CLIENT_TYPES/);
    assert.match(dialog, /htmlFor="valueCents"/);
    assert.match(dialog, /if \(kind === "billing"\) \{/);
    assert.match(card, /resolvedKind === "billing" && deal\.valueCents/);
    assert.match(workspace, /kind === "billing"/);
    assert.match(workspace, /showEstimatedValue=\{kind === "billing"\}/);
    assert.match(metrics, /showEstimatedValue/);
  });

  it("cabeçalhos da sidebar são botões com aria-expanded", () => {
    const nav = read("src/components/sidebar-nav.tsx");
    assert.match(nav, /type="button"/);
    assert.match(nav, /aria-expanded=\{open\}/);
    assert.match(nav, /aria-controls=\{panelId\}/);
    assert.match(nav, /aria-current=\{active \? "page" : undefined\}/);
    assert.doesNotMatch(nav, /role="menu"/);
    assert.doesNotMatch(nav, /Expandir tudo/);
    assert.doesNotMatch(nav, /Recolher tudo/);
    assert.doesNotMatch(nav, /expandAll/);
    assert.doesNotMatch(nav, /collapseAll/);
  });
});
