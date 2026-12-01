import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  commercialAttributionPayload,
  funnelBoardCopy,
  parseFunnelBoardKind,
  showsCommercialAttribution,
} from "./funnel-board-kind";

describe("isolamento da Régua de Cobranças", () => {
  it("cobrança usa Nome do Cliente e não envia campanha nem origem", () => {
    assert.equal(parseFunnelBoardKind("billing"), "billing");
    assert.equal(parseFunnelBoardKind(undefined), "sales");
    assert.equal(showsCommercialAttribution("billing"), false);
    assert.equal(showsCommercialAttribution("sales"), true);
    assert.deepEqual(commercialAttributionPayload("billing", "camp-1", "orig-1"), {});
    assert.deepEqual(commercialAttributionPayload("sales", "", ""), {
      campaignId: null,
      saleOriginId: null,
    });
    assert.deepEqual(commercialAttributionPayload("sales", "camp-1", "orig-1"), {
      campaignId: "camp-1",
      saleOriginId: "orig-1",
    });
    const billing = funnelBoardCopy("billing");
    const sales = funnelBoardCopy("sales");
    assert.equal(billing.nameLabel, "Nome do Cliente");
    assert.equal(billing.createTitle, "Nova cobrança");
    assert.match(billing.formDescription, /não altera o funil de vendas/);
    assert.equal(sales.nameLabel, "Nome do potencial cliente");
    assert.equal(sales.createTitle, "Nova oportunidade");
    assert.notEqual(billing.nameLabel, sales.nameLabel);
  });
});
