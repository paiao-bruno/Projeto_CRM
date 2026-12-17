import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, it } from "node:test";
import { SALES_FUNNEL_STAGE_CODES } from "./sales-funnel.constants";
import { SALES_FUNNEL_STAGE_FILL } from "./sales-funnel-stage-surfaces";

const root = process.cwd();

describe("Conversão entre etapas — apresentação", () => {
  it("deriva as cores das etapas estáveis e não altera os percentuais", () => {
    const viz = readFileSync(join(root, "src/components/sales-funnel/funnel-visualization.tsx"), "utf8");
    const css = readFileSync(join(root, "src/components/sales-funnel/stage-conversion.css"), "utf8");
    assert.match(viz, /sf-stage-conversion/);
    assert.match(viz, /salesFunnelStageAccent\(originStage\?\.code/);
    assert.match(viz, /salesFunnelStageAccent\(destinationStage\?\.code/);
    assert.match(viz, /formatPercent\(item\.rate\) === "—" \? "sem base"/);
    assert.match(css, /90deg,\s*var\(--origin-color\),\s*var\(--destination-color\)/);
    assert.equal(SALES_FUNNEL_STAGE_FILL[SALES_FUNNEL_STAGE_CODES.PROSPECCAO], "#FAC70F");
    assert.equal(SALES_FUNNEL_STAGE_FILL[SALES_FUNNEL_STAGE_CODES.SUCESSO], "#4609C1");
  });

  it("acrescenta o indicador final de Sucesso reutilizando a conversão geral", () => {
    const viz = readFileSync(join(root, "src/components/sales-funnel/funnel-visualization.tsx"), "utf8");
    const css = readFileSync(join(root, "src/components/sales-funnel/stage-conversion.css"), "utf8");
    assert.match(viz, /Sucesso — Primeiro pagamento confirmado/);
    assert.match(viz, /data-final="true"/);
    assert.match(viz, /formatConversion\(metrics\.totals\.successConversionRate\)/);
    assert.match(viz, /title=\{metrics\.definitions\.successConversion\}/);
    assert.match(viz, /SALES_FUNNEL_STAGE_FILL\[SALES_FUNNEL_STAGE_CODES\.SUCESSO\]/);
    assert.doesNotMatch(viz, /item\.to === "Sucesso" && item\.from === "Sucesso"/);
    assert.match(css, /data-final="true"/);
    assert.match(css, /#4609c1/);
  });
});
