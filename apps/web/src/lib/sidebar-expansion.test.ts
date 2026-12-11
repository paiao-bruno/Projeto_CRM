import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  emptyExpansionState,
  parseSidebarExpansion,
  readSidebarExpansion,
  serializeSidebarExpansion,
  sidebarStorageKey,
  writeSidebarExpansion,
} from "./sidebar-expansion";

describe("persistência da sidebar", () => {
  it("isola a chave por tenant e usuário, não pelo nome de exibição", () => {
    assert.equal(
      sidebarStorageKey("tenant-a", "user-1"),
      "webplus.nav.groups.v1:tenant-a:user-1",
    );
    assert.notEqual(sidebarStorageKey("tenant-a", "user-1"), sidebarStorageKey("tenant-b", "user-1"));
  });

  it("ignora JSON inválido, versão desconhecida e categorias extras", () => {
    assert.deepEqual(parseSidebarExpansion(null), emptyExpansionState());
    assert.deepEqual(parseSidebarExpansion({ v: 99, groups: { commercial: true } }), emptyExpansionState());
    const parsed = parseSidebarExpansion({
      v: 1,
      groups: { commercial: true, unknown: true, finance: "yes" },
    });
    assert.equal(parsed.commercial, true);
    assert.equal(parsed.finance, false);
    assert.equal("unknown" in parsed, false);
  });

  it("lê e grava sem quebrar quando o storage falha", () => {
    const broken = {
      getItem() {
        throw new Error("blocked");
      },
      setItem() {
        throw new Error("blocked");
      },
    };
    assert.deepEqual(readSidebarExpansion("k", broken), emptyExpansionState());
    assert.equal(writeSidebarExpansion("k", { ...emptyExpansionState(), admin: true }, broken), false);
    assert.equal(readSidebarExpansion("k").admin, true);
  });

  it("serializa formato versionado", () => {
    const state = { ...emptyExpansionState(), operations: true };
    assert.deepEqual(JSON.parse(serializeSidebarExpansion(state)), {
      v: 1,
      groups: state,
    });
  });
});
