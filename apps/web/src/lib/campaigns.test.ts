import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, it } from "node:test";
import {
  originNameKey,
  normalizeOriginName,
  DEFAULT_SALE_ORIGINS,
  CAMPAIGN_STATUSES,
  CAMPAIGN_STATUS_LABELS,
  AD_CHANNELS,
} from "./campaigns";

const campaignsPage = readFileSync(join(__dirname, "../app/(app)/campaigns/page.tsx"), "utf8");
const campaignSelect = readFileSync(join(__dirname, "../components/campaigns/campaign-select.tsx"), "utf8");
const commercialDashboard = readFileSync(
  join(__dirname, "../components/dashboard/commercial-dashboard.tsx"),
  "utf8",
);
const dashboardPage = readFileSync(join(__dirname, "../app/(app)/dashboard/page.tsx"), "utf8");
const campaignsRoute = readFileSync(join(__dirname, "../app/api/campaigns/[[...path]]/route.ts"), "utf8");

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

  it("oferece Deletar com confirmação permanente sem substituir Arquivar", () => {
    assert.match(campaignsPage, /Deletar/);
    assert.match(campaignsPage, /Excluir campanha permanentemente\?/);
    assert.match(campaignsPage, /Sim, excluir permanentemente/);
    assert.match(campaignsPage, /Não, cancelar/);
    assert.match(campaignsPage, /api\.delete\(`\/campaigns\/\$\{pendingDelete\.id\}`/);
    assert.match(campaignsPage, /variant="danger"/);
    assert.match(campaignsPage, /Arquivar/);
    assert.match(campaignsPage, /Detalhes/);
    assert.match(campaignsPage, /Salvar nome/);
    assert.match(campaignsRoute, /method: "DELETE"/);
    assert.match(campaignsRoute, /campaigns\(\)\.remove/);
  });

  it("remove Pesquisar campanhas do seletor do Funil e mantém seleção manual", () => {
    assert.equal(campaignSelect.includes("Pesquisar campanhas"), false);
    assert.equal(campaignSelect.includes('type="search"'), false);
    assert.match(campaignSelect, /aria-label="Campanha"/);
    assert.match(campaignSelect, /Sem campanha/);
    assert.match(campaignSelect, /limit: "200"/);
    assert.match(campaignSelect, /Carregar mais/);
    assert.match(campaignSelect, /Campanha indisponível/);
  });

  it("substitui o painel Cancelamentos da Comercial pelo gráfico Campanhas", () => {
    assert.match(commercialDashboard, />Campanhas</);
    assert.match(commercialDashboard, /Distribuição das oportunidades por campanha no período selecionado/);
    assert.match(commercialDashboard, /Nenhuma oportunidade com campanha no período selecionado/);
    assert.match(commercialDashboard, /data\.campaigns/);
    assert.equal(commercialDashboard.includes("<h2 className=\"font-bold\">Cancelamentos</h2>"), false);
    assert.match(dashboardPage, /Gestão de Cancelamentos/);
    assert.match(dashboardPage, /CancellationsDashboard/);
  });

  it("o card Nova campanha não exibe Canal e usa um rótulo de origem", () => {
    assert.equal(campaignsPage.includes("campaign-channel"), false);
    assert.equal(campaignsPage.includes('htmlFor="campaign-channel"'), false);
    assert.equal((campaignsPage.match(/Origem de Vendas/g) ?? []).length, 1);
    assert.match(campaignsPage, /channel: "LOCAL"/);
    const nome = campaignsPage.indexOf('id="campaign-name"');
    const origem = campaignsPage.indexOf('id="campaign-origin"');
    const descricao = campaignsPage.indexOf('id="campaign-description"');
    assert.ok(nome > 0 && origem > nome && descricao > origem);
  });
});

