import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const source = readFileSync(join(dirname(fileURLToPath(import.meta.url)), "page.tsx"), "utf8");

describe("página contínua de Campanhas", () => {
  it("remove abas e o card introdutório do WhatsApp", () => {
    assert.equal(source.includes('role="tablist"'), false);
    assert.equal(source.includes('role="tab"'), false);
    assert.equal(source.includes("Visão geral"), false);
    assert.equal(source.includes("Canais de divulgação"), false);
    assert.equal(source.includes("setTab"), false);
    assert.equal(source.includes("Nova campanha local"), false);
    assert.equal(source.includes("preços da plataforma"), false);
    assert.equal(source.includes("política comercial"), false);
  });

  it("compõe as três seções na ordem exigida", () => {
    const gestao = source.indexOf('id="gestao-campanhas-heading"');
    const whatsapp = source.indexOf('id="whatsapp-monitor-heading"');
    const canais = source.indexOf('id="canais-heading"');
    assert.ok(gestao > 0 && whatsapp > gestao && canais > whatsapp);
    assert.match(source, /Gestão de Campanhas/);
    assert.match(source, /Monitoramento de Campanhas do WhatsApp/);
    assert.match(source, /Canais de Divulgação/);
  });

  it("declara cenário B para origem no cadastro da campanha", () => {
    assert.match(source, /esta origem não será vinculada à campanha ao salvar/);
    assert.equal(source.includes("saleOriginId"), false);
    assert.match(source, /api\.post\("\/campaigns", draft, token\)/);
  });

  it("preserva Chat na gestão e não recria Voltar de aba", () => {
    assert.match(source, /href="\/inbox"/);
    assert.match(source, />\s*Chat\s*</);
    assert.equal(/Voltar/.test(source), false);
  });

  it("o card Nova campanha não exibe Canal e usa um rótulo de origem", () => {
    assert.equal(source.includes("campaign-channel"), false);
    assert.equal((source.match(/Origem de Vendas/g) ?? []).length, 1);
    assert.match(source, /channel: "LOCAL"/);
    const nome = source.indexOf('id="campaign-name"');
    const origem = source.indexOf('id="campaign-origin"');
    const descricao = source.indexOf('id="campaign-description"');
    assert.ok(nome > 0 && origem > nome && descricao > origem);
  });
});
