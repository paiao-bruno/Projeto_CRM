import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, it } from "node:test";
import { BRAND } from "./brand";

const root = process.cwd();
const read = (rel: string) => readFileSync(join(root, rel), "utf8");

describe("Quadro compacto e nomenclatura institucional", () => {
  it("preserva a marca Web+ Internet e não a usa como nome da organização no cadastro de seed", () => {
    assert.equal(BRAND.name, "Web+ Internet");
    const seed = readFileSync(join(root, "../api/src/modules/seed/seed.service.ts"), "utf8");
    assert.match(seed, /name: "Web\+"/);
    assert.doesNotMatch(seed, /name: "Web\+ Internet"/);
    assert.doesNotMatch(seed, /Fibra Plus ISP/);
  });

  it("filtros do quadro: ordem Pesquisar → Etapa → Responsável → Prioridade → períodos → Atualizar", () => {
    const filters = read("src/components/sales-funnel/filters-bar.tsx");
    const order = [
      filters.indexOf('htmlFor="search"'),
      filters.indexOf('htmlFor="stageCode"'),
      filters.indexOf('htmlFor="ownerMemberId"'),
      filters.indexOf('htmlFor="priority"'),
      filters.indexOf('htmlFor="createdFrom"'),
      filters.indexOf('htmlFor="createdTo"'),
      filters.indexOf("Atualizar"),
    ];
    for (let i = 1; i < order.length; i += 1) {
      assert.ok(order[i] > order[i - 1], `ordem quebrada no índice ${i}`);
    }
    assert.match(filters, /boardDensity/);
    assert.match(filters, /sf-filters-row/);
    assert.doesNotMatch(filters, /sm:grid-cols-2/);
    assert.match(filters, /Incluir perdidas/);
    assert.match(filters, /Incluir arquivadas/);
  });

  it("indicadores do Funil ficam após o Kanban e a compactação não vale para a régua", () => {
    const workspace = read("src/components/sales-funnel/funnel-workspace.tsx");
    const kanban = workspace.indexOf("<KanbanBoard");
    const summaries = workspace.indexOf('{ label: "Abertas"');
    const salesSummaries = workspace.lastIndexOf('{ label: "Abertas"');
    assert.ok(kanban > 0);
    assert.ok(salesSummaries > kanban);
    assert.match(workspace, /boardDensity=\{kind === "sales" && view === "board"\}/);
    assert.match(workspace, /compactLayout=\{kind === "sales"\}/);
    assert.match(workspace, /id="funnel-panel-metrics"/);
    const board = read("src/components/sales-funnel/kanban-board.tsx");
    assert.match(board, /min-w-\[280px\] max-w-\[320px\]/);
    assert.match(board, /sf-kanban/);
    assert.match(board, /sf-kanban-column/);
    const css = read("src/components/sales-funnel/sales-funnel-board.css");
    assert.match(board, /repeat\(\$\{Math\.max\(stages\.length, 1\)\}/);
    assert.match(css, /1\.85fr/);
    assert.doesNotMatch(workspace, /board\.stages\.every\(\(stage\) => stage\.deals\.length === 0\)/);
    void summaries;
  });
});
