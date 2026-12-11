import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { displayTenantName } from "./tenant-display";

describe("displayTenantName", () => {
  it("substitui apenas o nome legado Fibra Plus ISP", () => {
    assert.equal(displayTenantName("Fibra Plus ISP"), "Web+");
    assert.equal(displayTenantName(" Web+ "), "Web+");
    assert.equal(displayTenantName("Outra ISP"), "Outra ISP");
    assert.equal(displayTenantName("Web+ Internet"), "Web+ Internet");
  });
});
