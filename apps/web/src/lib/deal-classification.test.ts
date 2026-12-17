import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  DEAL_CLIENT_TYPES,
  DEAL_CONTACT_TYPES,
  resolveClientTypeWrite,
  resolveContactTypeWrite,
} from "./deal-classification";

describe("tipos de cliente e contato", () => {
  it("define exatamente duas opções de negócio por campo", () => {
    assert.deepEqual([...DEAL_CLIENT_TYPES], ["Pessoa Jurídica", "Pessoa Física"]);
    assert.deepEqual([...DEAL_CONTACT_TYPES], ["Receptivo", "Ativo"]);
  });

  it("omite o campo quando a atualização não o envia", () => {
    assert.equal(resolveClientTypeWrite(undefined, "Empresa").status, "omit");
  });

  it("aceita as quatro combinações canônicas e ausência", () => {
    for (const client of DEAL_CLIENT_TYPES) {
      for (const contact of DEAL_CONTACT_TYPES) {
        assert.deepEqual(resolveClientTypeWrite(client, null), { status: "ok", value: client });
        assert.deepEqual(resolveContactTypeWrite(contact, null), { status: "ok", value: contact });
      }
    }
    assert.deepEqual(resolveClientTypeWrite("", null), { status: "ok", value: null });
    assert.deepEqual(resolveContactTypeWrite("  ", null), { status: "ok", value: null });
  });

  it("preserva texto legado igual ao persistido e rejeita categoria livre nova", () => {
    const legacy = resolveClientTypeWrite("MEI", "MEI");
    assert.deepEqual(legacy, { status: "ok", value: "MEI" });
    const rejected = resolveClientTypeWrite("MEI", "Pessoa Física");
    assert.equal(rejected.status, "reject");
    const replaced = resolveContactTypeWrite("Ativo", "WhatsApp");
    assert.deepEqual(replaced, { status: "ok", value: "Ativo" });
  });
});
