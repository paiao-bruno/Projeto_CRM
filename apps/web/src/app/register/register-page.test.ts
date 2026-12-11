import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, it } from "node:test";

describe("página de cadastro", () => {
  it("reproduz a estrutura da referência e não concede sessão no cliente", () => {
    const page = readFileSync(join(process.cwd(), "src/app/register/page.tsx"), "utf8");
    assert.match(page, /Criar conta/);
    assert.match(page, /Web\+ \/ Vértice/);
    assert.match(page, /em um só lugar/);
    assert.match(page, /CRM e Funil de Vendas/);
    assert.match(page, /Atendimento e Operação/);
    assert.match(page, /Automação e Campanhas/);
    assert.match(page, /\/auth\/register/);
    assert.match(page, /acceptedTerms/);
    assert.match(page, /\/legal\/termos/);
    assert.match(page, /\/legal\/privacidade/);
    assert.match(page, /Voltar para o site/);
    assert.doesNotMatch(page, /localStorage/);
    assert.doesNotMatch(page, /accessToken/);
  });
});
