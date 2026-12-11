import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  assertLocalHost,
  REFERENCE_ORG_NEXT_NAME,
  REFERENCE_ORG_PREVIOUS_NAMES,
} from "./rename-org-display-name.mjs";

describe("rename-org-display-name", () => {
  it("define Web+ como nome institucional, não a marca do produto", () => {
    assert.equal(REFERENCE_ORG_NEXT_NAME, "Web+");
    assert.ok(REFERENCE_ORG_PREVIOUS_NAMES.includes("Fibra Plus ISP"));
    assert.ok(REFERENCE_ORG_PREVIOUS_NAMES.includes("Web+ Internet"));
  });

  it("aceita apenas loopback", () => {
    assert.equal(assertLocalHost("postgresql://crm:crm@127.0.0.1:5432/isp_crm").host, "127.0.0.1");
    assert.throws(
      () => assertLocalHost("postgresql://crm:crm@db.example.com:5432/isp_crm"),
      /loopback/,
    );
  });
});
