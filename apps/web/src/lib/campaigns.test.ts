import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import {
  originNameKey,
  normalizeOriginName,
  DEFAULT_SALE_ORIGINS,
  CAMPAIGN_STATUSES,
  CAMPAIGN_STATUS_LABELS,
  AD_CHANNELS,
} from "./campaigns";

const campaignsPage = readFileSync(
  join(dirname(fileURLToPath(import.meta.url)), "../app/(app)/campaigns/page.tsx"),
  "utf8",
);

describe("origens de venda", () => {
  it("normaliza caixa e espaços equivalentes", () => {
    assert.equal(originNameKey("  Site  "), originNameKey("site"));
    assert.equal(originNameKey("Google   Ads"), originNameKey("google ads"));
    assert.equal(normalizeOriginName("  Indicação  "), "Indicação");
  });

  it("rotula todos os estados de campanha sem restringir a envio", () => {
    assert.equal(CAMPAIGN_STATUSES.length, 7);
    for (const status of CAMPAIGN_STATUSES) {
      assert.ok(CAMPAIGN_STATUS_LABELS[status]);
    }
    assert.equal(AD_CHANNELS.length, 6);
  });

  it("inclui as sete origens padrão", () => {
    assert.deepEqual([...DEFAULT_SALE_ORIGINS], [
      "Indicação",
      "Site",
      "Instagram",
      "Facebook",
      "Google",
      "Prospecção ativa",
      "Cliente antigo",
    ]);
  });
});

describe("página contínua de Campanhas", () => {
  it("remove abas e o card introdutório do WhatsApp", () => {
    assert.equal(campaignsPage.includes('role="tablist"'), false);
    assert.equal(campaignsPage.includes("setTab"), false);
    assert.equal(campaignsPage.includes("Nova campanha local"), false);
    assert.equal(campaignsPage.includes("preços da plataforma"), false);
  });

  it("compõe as três seções e declara cenário B", () => {
    const gestao = campaignsPage.indexOf('id="gestao-campanhas-heading"');
    const whatsapp = campaignsPage.indexOf('id="whatsapp-monitor-heading"');
    const canais = campaignsPage.indexOf('id="canais-heading"');
    assert.ok(gestao > 0 && whatsapp > gestao && canais > whatsapp);
    assert.match(campaignsPage, /esta origem não será vinculada à campanha ao salvar/);
    assert.equal(campaignsPage.includes("saleOriginId"), false);
    assert.match(campaignsPage, /href="\/inbox"/);
  });
});

