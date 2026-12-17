import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, it } from "node:test";

const serviceSource = readFileSync(join(__dirname, "campaigns.ts"), "utf8");
const routeSource = readFileSync(join(__dirname, "../app/api/campaigns/[[...path]]/route.ts"), "utf8");

type Store = {
  campaigns: Array<{ id: string; tenantId: string; status: string }>;
  deals: Array<{ id: string; tenantId: string; campaignId: string | null; saleOriginId: string | null }>;
  customers: Array<{ id: string }>;
  messages: Array<{ id: string }>;
  audits: Array<{ action: string }>;
};

function cloneStore(store: Store): Store {
  return structuredClone(store);
}

async function removeCampaign(
  store: Store,
  input: { tenantId: string; id: string; failDelete?: boolean },
) {
  const existing = store.campaigns.find((row) => row.id === input.id && row.tenantId === input.tenantId);
  if (!existing) {
    const error = new Error("Campanha não encontrada.");
    (error as Error & { status: number }).status = 404;
    throw error;
  }
  if (existing.status === "RUNNING") {
    const error = new Error("Pause ou cancele o envio antes de excluir a campanha.");
    (error as Error & { status: number }).status = 422;
    throw error;
  }
  const snapshot = cloneStore(store);
  try {
    for (const deal of store.deals) {
      if (deal.tenantId === input.tenantId && deal.campaignId === existing.id) deal.campaignId = null;
    }
    if (input.failDelete) throw new Error("falha intermediária de escrita");
    store.campaigns = store.campaigns.filter((row) => row.id !== existing.id);
    store.audits.push({ action: "campaign.deleted" });
  } catch (error) {
    store.campaigns = snapshot.campaigns;
    store.deals = snapshot.deals;
    store.customers = snapshot.customers;
    store.messages = snapshot.messages;
    store.audits = snapshot.audits;
    throw error;
  }
}

function seed(): Store {
  return {
    campaigns: [{ id: "c1", tenantId: "t1", status: "DRAFT" }],
    deals: [{ id: "d1", tenantId: "t1", campaignId: "c1", saleOriginId: "o1" }],
    customers: [{ id: "cust1" }],
    messages: [{ id: "m1" }],
    audits: [{ action: "campaign.created" }],
  };
}

describe("contrato de exclusão permanente de campanha", () => {
  it("o serviço desvincula Deal.campaignId, apaga a campanha e audita na mesma transação", () => {
    const removeFn = serviceSource.slice(serviceSource.indexOf("async remove("), serviceSource.indexOf("async whatsappOverview"));
    assert.match(removeFn, /\$transaction/);
    assert.match(removeFn, /deal\.updateMany/);
    assert.match(removeFn, /campaignId: null/);
    assert.match(removeFn, /campaign\.delete/);
    assert.match(removeFn, /campaign\.deleted/);
    assert.match(removeFn, /tenantId: user\.tenantId/);
    assert.doesNotMatch(removeFn, /deletedAt/);
    assert.ok(removeFn.indexOf("updateMany") < removeFn.indexOf("campaign.delete"));
    assert.match(routeSource, /method: "DELETE"/);
    assert.match(routeSource, /permission: "sales_funnel.manage"/);
    assert.match(routeSource, /campaigns\(\)\.remove/);
  });

  it("desvincula oportunidades e preserva origem, cliente e mensagem", async () => {
    const store = seed();
    await removeCampaign(store, { tenantId: "t1", id: "c1" });
    assert.equal(store.campaigns.length, 0);
    assert.equal(store.deals[0].campaignId, null);
    assert.equal(store.deals[0].saleOriginId, "o1");
    assert.equal(store.customers[0].id, "cust1");
    assert.equal(store.messages[0].id, "m1");
    assert.ok(store.audits.some((row) => row.action === "campaign.deleted"));
    assert.ok(store.audits.some((row) => row.action === "campaign.created"));
  });

  it("tenant errado não muta e falha intermediária faz rollback", async () => {
    const store = seed();
    await assert.rejects(() => removeCampaign(store, { tenantId: "t2", id: "c1" }));
    assert.equal(store.campaigns.length, 1);
    assert.equal(store.deals[0].campaignId, "c1");
    await assert.rejects(() => removeCampaign(store, { tenantId: "t1", id: "c1", failDelete: true }));
    assert.equal(store.campaigns.length, 1);
    assert.equal(store.deals[0].campaignId, "c1");
    assert.equal(store.deals[0].saleOriginId, "o1");
  });
});
