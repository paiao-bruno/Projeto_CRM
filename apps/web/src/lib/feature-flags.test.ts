import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { ALL_NAV_ITEMS, NAV_GROUPS, buildNavItems, buildVisibleNav, defaultLandingPath, isFeatureEnabled, isMockRouteEnabled } from "./feature-flags";

describe("feature-flags", () => {
  it("disables mock modules by default in production", () => {
    const env = {
      NODE_ENV: "production",
      NEXT_PUBLIC_ENABLE_CAMPAIGNS: undefined,
      NEXT_PUBLIC_ENABLE_FLOWS: undefined,
      NEXT_PUBLIC_ENABLE_SCHEDULE: undefined,
      NEXT_PUBLIC_ENABLE_TEAM_CHAT: undefined,
    };

    const nav = buildNavItems(env);
    const hrefs = nav.map((item) => item.href);

    assert.ok(hrefs.includes("/dashboard"));
    assert.ok(hrefs.includes("/customers"));
    assert.ok(hrefs.includes("/campaigns"));
    assert.ok(!hrefs.includes("/flows"));
    assert.ok(!hrefs.includes("/schedule"));
    assert.ok(!hrefs.includes("/team-chat"));
  });

  it("shows mock modules only when explicitly enabled", () => {
    const env = {
      NODE_ENV: "development",
      NEXT_PUBLIC_ENABLE_CAMPAIGNS: "true",
      NEXT_PUBLIC_ENABLE_FLOWS: "true",
      NEXT_PUBLIC_ENABLE_SCHEDULE: "true",
      NEXT_PUBLIC_ENABLE_TEAM_CHAT: "true",
    };

    const nav = buildNavItems(env);
    const hrefs = nav.map((item) => item.href);

    assert.ok(hrefs.includes("/campaigns"));
    assert.ok(hrefs.includes("/flows"));
    assert.ok(hrefs.includes("/schedule"));
    assert.ok(hrefs.includes("/team-chat"));
  });

  it("keeps stable modules visible regardless of mock flags", () => {
    const env = {
      NODE_ENV: "production",
      NEXT_PUBLIC_ENABLE_CAMPAIGNS: "false",
      NEXT_PUBLIC_ENABLE_FLOWS: "false",
      NEXT_PUBLIC_ENABLE_SCHEDULE: "false",
      NEXT_PUBLIC_ENABLE_TEAM_CHAT: "false",
    };

    const nav = buildNavItems(env);
    const hrefs = nav.map((item) => item.href);

    for (const required of ["/dashboard", "/integrations", "/inbox", "/sales-funnel", "/billing-collection", "/customers", "/contracts", "/invoices", "/campaigns", "/ai-agents"]) {
      assert.ok(hrefs.includes(required), `missing ${required}`);
    }
    const core = [
      "/dashboard",
      "/inbox",
      "/sales-funnel",
      "/campaigns",
      "/customers",
      "/billing-collection",
      "/contracts",
      "/invoices",
      "/ai-agents",
      "/boards",
      "/history",
      "/integrations",
      "/team",
      "/audit",
    ];
    assert.deepEqual(
      hrefs.filter((href) => core.includes(href)),
      core,
    );
  });

  it("blocks mock routes unless enabled via env", () => {
    const disabledEnv = {
      NEXT_PUBLIC_ENABLE_FLOWS: "false",
    };

    assert.equal(isMockRouteEnabled("/campaigns", disabledEnv), true);
    assert.equal(isMockRouteEnabled("/customers", disabledEnv), true);
    assert.equal(isMockRouteEnabled("/flows", disabledEnv), false);

    const enabledEnv = {
      NEXT_PUBLIC_ENABLE_FLOWS: "true",
    };

    assert.equal(isFeatureEnabled("flows", enabledEnv), true);
    assert.equal(isMockRouteEnabled("/flows", enabledEnv), true);
  });

  it("declares remaining mock nav entries with feature keys", () => {
    const mockItems = ALL_NAV_ITEMS.filter((item) =>
      ["/flows", "/schedule"].includes(item.href),
    );
    assert.equal(mockItems.every((item) => Boolean(item.feature)), true);
    const campaigns = ALL_NAV_ITEMS.find((item) => item.href === "/campaigns");
    assert.equal(campaigns?.label, "Campanhas");
    assert.equal(campaigns?.feature, undefined);
    assert.equal(campaigns?.permission, "sales_funnel.read");
  });

  it("menu único: não existe mais /chat e itens seguem as permissões", () => {
    const all = ALL_NAV_ITEMS.map((item) => item.href);
    assert.ok(!all.includes("/chat"));
    const agent = buildNavItems({}, ["chat.read", "chat.reply"]).map((item) => item.href);
    assert.deepEqual(agent, ["/inbox", "/boards"]);
    const admin = buildNavItems({}, ["dashboard.read", "chat.read", "customers.manage", "sales_funnel.read", "ai_agents.manage", "crm.manage"]).map((item) => item.href);
    assert.deepEqual(admin, [
      "/dashboard",
      "/inbox",
      "/sales-funnel",
      "/campaigns",
      "/customers",
      "/billing-collection",
      "/contracts",
      "/invoices",
      "/ai-agents",
      "/boards",
      "/integrations",
    ]);
  });

  it("agrupa 14 módulos: dois independentes e quatro categorias de três", () => {
    const core = ALL_NAV_ITEMS.filter((item) => !item.feature);
    assert.equal(core.length, 14);
    assert.equal(ALL_NAV_ITEMS.find((item) => item.href === "/sales-funnel")?.label, "CRM / Funil de Vendas");
    assert.equal(ALL_NAV_ITEMS.find((item) => item.href === "/customers")?.label, "Clientes");
    assert.equal(NAV_GROUPS.length, 4);
    assert.ok(NAV_GROUPS.every((group) => group.hrefs.length === 3));
    const restricted = buildVisibleNav({}, ["chat.read"]);
    assert.deepEqual(restricted.independents.map((item) => item.href), ["/inbox"]);
    assert.equal(restricted.groups.length, 1);
    assert.equal(restricted.groups[0].id, "operations");
    assert.deepEqual(restricted.groups[0].items.map((item) => item.href), ["/boards"]);
  });

  it("destino padrão após login respeita permissões", () => {
    assert.equal(defaultLandingPath(["dashboard.read", "chat.read"]), "/dashboard");
    assert.equal(defaultLandingPath(["chat.read"]), "/inbox");
    assert.equal(defaultLandingPath(["sales_funnel.read"]), "/sales-funnel");
    assert.equal(defaultLandingPath([]), "/inbox");
  });
});
