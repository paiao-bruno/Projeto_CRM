export type FeatureFlagKey = "flows" | "schedule" | "teamChat";

const FEATURE_ENV: Record<FeatureFlagKey, string> = {
  flows: "NEXT_PUBLIC_ENABLE_FLOWS",
  schedule: "NEXT_PUBLIC_ENABLE_SCHEDULE",
  teamChat: "NEXT_PUBLIC_ENABLE_TEAM_CHAT",
};

export function isFeatureEnabled(
  feature: FeatureFlagKey,
  env: Record<string, string | undefined> = process.env,
) {
  return env[FEATURE_ENV[feature]] === "true";
}

export type NavItem = {
  href: string;
  label: string;
  icon: string;
  /** Permissão exigida para exibir o item (mesmo mapeamento usado pelas rotas /api). */
  permission?: string;
  feature?: FeatureFlagKey;
};

export type NavGroupId = "commercial" | "finance" | "operations" | "admin";

export type NavGroupDef = {
  id: NavGroupId;
  label: string;
  icon: string;
  hrefs: readonly string[];
};

/** Independentes, depois os 12 itens das quatro categorias, na ordem de apresentação. */
export const ALL_NAV_ITEMS: NavItem[] = [
  { href: "/dashboard", label: "Dashboard", icon: "LayoutDashboard", permission: "dashboard.read" },
  { href: "/inbox", label: "Caixa de entrada", icon: "Inbox", permission: "chat.read" },
  { href: "/sales-funnel", label: "CRM / Funil de Vendas", icon: "Kanban", permission: "sales_funnel.read" },
  { href: "/campaigns", label: "Campanhas", icon: "Megaphone", permission: "sales_funnel.read" },
  { href: "/customers", label: "Clientes", icon: "Users", permission: "customers.manage" },
  { href: "/billing-collection", label: "Régua de cobranças", icon: "Wallet", permission: "sales_funnel.read" },
  { href: "/contracts", label: "Contratos", icon: "FileText", permission: "customers.manage" },
  { href: "/invoices", label: "Faturas", icon: "Receipt", permission: "customers.manage" },
  { href: "/ai-agents", label: "Agentes", icon: "Bot", permission: "ai_agents.manage" },
  { href: "/boards", label: "Quadro ao vivo", icon: "Columns3", permission: "chat.read" },
  { href: "/history", label: "Histórico", icon: "Search", permission: "chat.transfer" },
  { href: "/integrations", label: "Integrações", icon: "Plug", permission: "crm.manage" },
  { href: "/team", label: "Equipe e setores", icon: "UserCog", permission: "team.manage" },
  { href: "/audit", label: "Auditoria", icon: "ScrollText", permission: "audit.read" },
  { href: "/flows", label: "Flows", icon: "GitBranch", feature: "flows" },
  { href: "/schedule", label: "Agenda", icon: "CalendarDays", feature: "schedule" },
  { href: "/team-chat", label: "Chat interno", icon: "Hash", feature: "teamChat" },
];

export const NAV_INDEPENDENT_HREFS = ["/dashboard", "/inbox"] as const;

export const NAV_GROUPS: readonly NavGroupDef[] = [
  {
    id: "commercial",
    label: "Comercial",
    icon: "Briefcase",
    hrefs: ["/sales-funnel", "/campaigns", "/customers"],
  },
  {
    id: "finance",
    label: "Financeiro e contratos",
    icon: "Wallet",
    hrefs: ["/billing-collection", "/contracts", "/invoices"],
  },
  {
    id: "operations",
    label: "Atendimento e operação",
    icon: "Headset",
    hrefs: ["/ai-agents", "/boards", "/history"],
  },
  {
    id: "admin",
    label: "Administração",
    icon: "Settings",
    hrefs: ["/integrations", "/team", "/audit"],
  },
];

const GROUPED_HREFS = new Set(NAV_GROUPS.flatMap((group) => [...group.hrefs]));
const INDEPENDENT_SET = new Set<string>(NAV_INDEPENDENT_HREFS);

export function isNavItemActive(pathname: string, href: string) {
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function findActiveNavItem(pathname: string, items: readonly NavItem[] = ALL_NAV_ITEMS) {
  return items.find((item) => isNavItemActive(pathname, item.href));
}

export function groupIdForPath(pathname: string): NavGroupId | null {
  for (const group of NAV_GROUPS) {
    if (group.hrefs.some((href) => isNavItemActive(pathname, href))) return group.id;
  }
  return null;
}

export function buildNavItems(
  env: Record<string, string | undefined> = process.env,
  permissions?: readonly string[],
) {
  const granted = permissions ? new Set(permissions) : null;
  return ALL_NAV_ITEMS.filter((item) => {
    if (item.feature && !isFeatureEnabled(item.feature, env)) return false;
    if (granted && item.permission && !granted.has(item.permission)) return false;
    return true;
  });
}

export type VisibleNav = {
  independents: NavItem[];
  groups: Array<NavGroupDef & { items: NavItem[] }>;
  extras: NavItem[];
};

export function buildVisibleNav(
  env: Record<string, string | undefined> = process.env,
  permissions?: readonly string[],
): VisibleNav {
  const allowed = buildNavItems(env, permissions);
  const byHref = new Map(allowed.map((item) => [item.href, item]));
  return {
    independents: NAV_INDEPENDENT_HREFS.map((href) => byHref.get(href)).filter(
      (item): item is NavItem => Boolean(item),
    ),
    groups: NAV_GROUPS.map((group) => ({
      ...group,
      items: group.hrefs.map((href) => byHref.get(href)).filter((item): item is NavItem => Boolean(item)),
    })).filter((group) => group.items.length > 0),
    extras: allowed.filter((item) => !INDEPENDENT_SET.has(item.href) && !GROUPED_HREFS.has(item.href)),
  };
}

/** Primeira rota permitida: destino padrão após login e na raiz do site. */
export function defaultLandingPath(permissions: readonly string[] | undefined): string {
  const first = buildNavItems({}, permissions ?? []).find((item) => item.permission);
  return first?.href ?? "/inbox";
}

export const MOCK_FEATURE_ROUTES: Record<FeatureFlagKey, string> = {
  flows: "/flows",
  schedule: "/schedule",
  teamChat: "/team-chat",
};

export function isMockRouteEnabled(pathname: string, env: Record<string, string | undefined> = process.env) {
  for (const [feature, route] of Object.entries(MOCK_FEATURE_ROUTES) as Array<[FeatureFlagKey, string]>) {
    if (pathname === route || pathname.startsWith(`${route}/`)) {
      return isFeatureEnabled(feature, env);
    }
  }

  return true;
}
