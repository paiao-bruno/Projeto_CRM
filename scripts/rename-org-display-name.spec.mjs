import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { assertLocalHost } from "./rename-org-display-name.mjs";

describe("rename-org-display-name", () => {
  it("aceita apenas loopback", () => {
    assert.equal(assertLocalHost("postgresql://crm:crm@127.0.0.1:5432/isp_crm").host, "127.0.0.1");
    assert.throws(
      () => assertLocalHost("postgresql://crm:crm@db.example.com:5432/isp_crm"),
      /loopback/,
    );
  });
});
