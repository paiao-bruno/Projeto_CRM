import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  BASE_EVOLUTION_SERIES_COLORS,
  DATA_VISUALIZATION_PALETTE,
  dataVizColorAt,
  dataVizStableColor,
  growthHorizonColor,
} from "./data-visualization-palette";
import { SALES_FUNNEL_STAGE_CODES } from "./sales-funnel.constants";
import { SALES_FUNNEL_STAGE_FILL } from "./sales-funnel-stage-surfaces";

describe("paleta oficial de visualização", () => {
  it("expõe as sete cores-base na ordem definida", () => {
    assert.deepEqual([...DATA_VISUALIZATION_PALETTE], [
      "#FAC70F",
      "#EA890B",
      "#E43111",
      "#F91018",
      "#EB0A6F",
      "#AD0BAD",
      "#4609C1",
    ]);
  });

  it("mapeia etapas comerciais pelos códigos estáveis", () => {
    assert.equal(SALES_FUNNEL_STAGE_FILL[SALES_FUNNEL_STAGE_CODES.PROSPECCAO], DATA_VISUALIZATION_PALETTE[0]);
    assert.equal(SALES_FUNNEL_STAGE_FILL[SALES_FUNNEL_STAGE_CODES.SUCESSO], DATA_VISUALIZATION_PALETTE[6]);
  });

  it("deriva categorias extras sem sair da família cromática", () => {
    assert.equal(dataVizColorAt(0), "#FAC70F");
    assert.notEqual(dataVizColorAt(7), dataVizColorAt(0));
    assert.match(dataVizColorAt(7), /^#[0-9A-F]{6}$/);
  });

  it("mantém cor estável por identificador de campanha", () => {
    assert.equal(dataVizStableColor("cmp-1"), dataVizStableColor("cmp-1"));
    assert.ok(DATA_VISUALIZATION_PALETTE.includes(dataVizStableColor("cmp-1") as (typeof DATA_VISUALIZATION_PALETTE)[number]));
  });

  it("associa horizontes de crescimento e séries de evolução", () => {
    assert.equal(growthHorizonColor("weekly"), "#FAC70F");
    assert.equal(growthHorizonColor("annual"), "#AD0BAD");
    assert.equal(BASE_EVOLUTION_SERIES_COLORS.realized, "#FAC70F");
    assert.equal(BASE_EVOLUTION_SERIES_COLORS.target, "#4609C1");
  });
});
