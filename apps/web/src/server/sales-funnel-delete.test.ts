import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, it } from "node:test";

const serviceSource = readFileSync(join(__dirname, "sales-funnel.ts"), "utf8");
const routeSource = readFileSync(join(__dirname, "../app/api/sales-funnel/[...path]/route.ts"), "utf8");
const dialogSource = readFileSync(join(__dirname, "../components/sales-funnel/deal-dialog.tsx"), "utf8");
const campaignService = readFileSync(join(__dirname, "campaigns.ts"), "utf8");

type Store = {
  deals: Array<{
    id: string;
    tenantId: string;
    title: string;
    campaignId: string | null;
    saleOriginId: string | null;
    customerId: string | null;
  }>;
  campaigns: Array<{ id: string }>;
  origins: Array<{ id: string }>;
  customers: Array<{ id: string }>;
  contacts: Array<{ id: string }>;
  payments: Array<{ id: string; dealId: string | null }>;
  events: Array<{ id: string; dealId: string | null }>;
  history: Array<{ id: string; dealId: string }>;
  audits: Array<{ action: string }>;
};

function cloneStore(store: Store): Store {
  return structuredClone(store);
}

async function removeDeal(store: Store, input: { tenantId: string; id: string; failDelete?: boolean }) {
  const existing = store.deals.find((row) => row.id === input.id && row.tenantId === input.tenantId);
  if (!existing) {
    const error = new Error("Oportunidade não encontrada.");
    (error as Error & { status: number }).status = 404;
    throw error;
  }
  const snapshot = cloneStore(store);
  try {
    for (const payment of store.payments) {
      if (payment.dealId === existing.id) payment.dealId = null;
    }
    for (const event of store.events) {
      if (event.dealId === existing.id) event.dealId = null;
    }
    if (input.failDelete) throw new Error("falha intermediária de escrita");
    store.history = store.history.filter((row) => row.dealId !== existing.id);
    store.deals = store.deals.filter((row) => row.id !== existing.id);
    store.audits.push({ action: "deal.deleted" });
  } catch (error) {
    store.deals = snapshot.deals;
    store.campaigns = snapshot.campaigns;
    store.origins = snapshot.origins;
    store.customers = snapshot.customers;
    store.contacts = snapshot.contacts;
    store.payments = snapshot.payments;
    store.events = snapshot.events;
    store.history = snapshot.history;
    store.audits = snapshot.audits;
    throw error;
  }
}

function seed(): Store {
  return {
    deals: [
      {
        id: "d1",
        tenantId: "t1",
        title: "Oportunidade teste isolada",
        campaignId: "c1",
        saleOriginId: "o1",
        customerId: "cust1",
      },
      {
        id: "d2",
        tenantId: "t1",
        title: "Outra oportunidade do mesmo cliente",
        campaignId: "c1",
        saleOriginId: "o1",
        customerId: "cust1",
      },
    ],
    campaigns: [{ id: "c1" }],
    origins: [{ id: "o1" }],
    customers: [{ id: "cust1" }],
    contacts: [{ id: "ct1" }],
    payments: [{ id: "p1", dealId: "d1" }],
    events: [{ id: "e1", dealId: "d1" }],
    history: [{ id: "h1", dealId: "d1" }],
    audits: [{ action: "deal.created" }],
  };
}

describe("contrato de exclusão permanente de oportunidade", () => {
  it("o serviço remove o Deal, não a campanha, e desvincula pagamentos na transação", () => {
    const removeFn = serviceSource.slice(
      serviceSource.indexOf("async removeDeal("),
      serviceSource.indexOf("async restoreDeal("),
    );
    assert.match(removeFn, /\$transaction/);
    assert.match(removeFn, /dealPaymentConfirmation\.updateMany/);
    assert.match(removeFn, /dealId: null/);
    assert.match(removeFn, /funnelCommercialEvent\.updateMany/);
    assert.match(removeFn, /deal\.delete/);
    assert.match(removeFn, /deal\.deleted/);
    assert.match(removeFn, /tenantId: user\.tenantId/);
    assert.match(removeFn, /BILLING_COLLECTION_PIPELINE_NAME/);
    assert.match(removeFn, /kind === "billing"/);
    assert.doesNotMatch(removeFn, /campaign\.delete/);
    assert.doesNotMatch(removeFn, /confirmPayment/);
    assert.ok(removeFn.indexOf("updateMany") < removeFn.indexOf("deal.delete"));
    assert.match(routeSource, /export async function DELETE/);
    assert.match(routeSource, /sales_funnel\.manage/);
    assert.match(routeSource, /removeDeal/);
    assert.doesNotMatch(removeFn, /campaigns\(\)\.remove/);
    assert.match(campaignService, /async remove\(/);
    assert.match(dialogSource, /Excluir oportunidade permanentemente\?/);
    assert.doesNotMatch(
      dialogSource.slice(dialogSource.indexOf("Excluir oportunidade"), dialogSource.indexOf("Não, cancelar")),
      /excluir a campanha/,
    );
  });

  it("desvincula pagamento e evento, apaga só o cartão e preserva campanha, origem, cliente e outra oportunidade", async () => {
    const store = seed();
    await removeDeal(store, { tenantId: "t1", id: "d1" });
    assert.equal(store.deals.map((row) => row.id).join(","), "d2");
    assert.equal(store.campaigns[0].id, "c1");
    assert.equal(store.origins[0].id, "o1");
    assert.equal(store.customers[0].id, "cust1");
    assert.equal(store.contacts[0].id, "ct1");
    assert.equal(store.payments[0].dealId, null);
    assert.equal(store.events[0].dealId, null);
    assert.equal(store.history.length, 0);
    assert.ok(store.audits.some((row) => row.action === "deal.deleted"));
  });

  it("tenant errado não muta e falha intermediária faz rollback completo", async () => {
    const store = seed();
    await assert.rejects(() => removeDeal(store, { tenantId: "t2", id: "d1" }));
    assert.equal(store.deals.length, 2);
    assert.equal(store.payments[0].dealId, "d1");
    await assert.rejects(() => removeDeal(store, { tenantId: "t1", id: "d1", failDelete: true }));
    assert.equal(store.deals.length, 2);
    assert.equal(store.payments[0].dealId, "d1");
    assert.equal(store.events[0].dealId, "d1");
    assert.equal(store.campaigns[0].id, "c1");
  });
});
