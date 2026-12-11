"use client";

import { LogOut } from "lucide-react";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { useRequireAuth } from "@/components/auth-provider";
import { SidebarNav } from "@/components/sidebar-nav";
import { BRAND } from "@/lib/brand";
import { displayTenantName } from "@/lib/tenant-display";
import { ALL_NAV_ITEMS, findActiveNavItem } from "@/lib/feature-flags";
import { inboxApi } from "@/lib/inbox-client";

type Presence = "ONLINE" | "AWAY" | "OFFLINE";
const HEARTBEAT_MS = 30_000;

/** Layout único do site: menu, sessão, organização e presença compartilhados por todas as telas. */
export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { user, token, loading, logout } = useRequireAuth();
  const [presence, setPresence] = useState<Presence>("ONLINE");
  const [presenceReady, setPresenceReady] = useState(false);
  const canChat = Boolean(user?.permissions?.includes("chat.read"));

  // A escolha de presença é do servidor: o reload restaura o que a pessoa escolheu em vez de voltar a ONLINE.
  useEffect(() => {
    if (!token || !canChat) return;
    let cancelled = false;
    inboxApi
      .getPresence(token)
      .then((state) => {
        if (!cancelled) setPresence(state.choice);
      })
      .catch(() => undefined)
      .finally(() => {
        if (!cancelled) setPresenceReady(true);
      });
    return () => {
      cancelled = true;
    };
  }, [token, canChat]);

  useEffect(() => {
    if (!token || !canChat || !presenceReady) return;
    const send = (status: Presence) => void inboxApi.presence(token, status).catch(() => undefined);
    send(presence);
    if (presence === "OFFLINE") return;
    const timer = setInterval(() => send(presence), HEARTBEAT_MS);
    return () => clearInterval(timer);
  }, [token, canChat, presence, presenceReady]);

  const current = findActiveNavItem(pathname ?? "", ALL_NAV_ITEMS);
  const forbidden = Boolean(current?.permission && !user?.permissions?.includes(current.permission));
  const orgName = displayTenantName(user?.tenantName);

  useEffect(() => {
    if (!current) {
      document.title = BRAND.name;
      return;
    }
    document.title = `${current.label} | ${BRAND.name}`;
  }, [current]);

  if (loading || !user || !token) {
    return <div className="flex min-h-screen items-center justify-center vx-muted">Carregando...</div>;
  }

  async function signOut() {
    logout();
  }

  return (
    <div className="flex min-h-screen">
      <aside
        className="sticky top-0 hidden h-screen w-64 shrink-0 flex-col border-r p-4 md:flex"
        style={{ borderColor: "var(--vx-border)", background: "var(--vx-sidebar)" }}
      >
        <div className="mb-6 flex items-center gap-3">
          <span
            className="flex h-10 w-10 items-center justify-center rounded-xl text-xs font-bold"
            style={{ background: "var(--vx-primary)", color: "#fff" }}
            aria-hidden
          >
            {BRAND.initial}
          </span>
          <div>
            <p className="font-bold leading-tight">{BRAND.name}</p>
            <p className="text-xs vx-muted">{BRAND.tagline}</p>
          </div>
        </div>
        <SidebarNav
          variant="desktop"
          permissions={user.permissions}
          tenantId={user.tenantId}
          userId={user.sub}
        />
        <div className="mt-auto pt-3 text-xs vx-muted">
          <p className="font-semibold" style={{ color: "var(--vx-text)" }}>
            {orgName}
          </p>
          <p>{user.role}</p>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header
          className="sticky top-0 z-20 flex items-center justify-between gap-3 border-b px-4 py-3"
          style={{ borderColor: "var(--vx-border)", background: "var(--vx-header)" }}
        >
          <div>
            <p className="text-sm font-semibold">{orgName}</p>
            {current ? (
              <p className="text-xs vx-muted" aria-label="Navegação">
                {orgName} / {current.label}
              </p>
            ) : null}
          </div>
          <div className="flex items-center gap-3">
            {canChat ? (
              <label className="flex items-center gap-2 text-sm">
                <span className="vx-muted hidden sm:inline">Presença</span>
                <select
                  className="vx-input"
                  style={{ width: 120 }}
                  value={presence}
                  onChange={(event) => setPresence(event.target.value as Presence)}
                  aria-label="Minha presença"
                >
                  <option value="ONLINE">Online</option>
                  <option value="AWAY">Ausente</option>
                  <option value="OFFLINE">Offline</option>
                </select>
              </label>
            ) : null}
            <span className="hidden text-sm sm:inline">{user.name}</span>
            <button className="vx-btn" onClick={() => void signOut()} type="button">
              <LogOut size={15} /> Sair
            </button>
          </div>
        </header>
        <div
          className="border-b px-2 py-2 md:hidden"
          style={{ borderColor: "var(--vx-border)", background: "var(--vx-header)" }}
        >
          <div className="mb-2 flex items-center gap-2 px-2">
            <span
              className="flex h-8 w-8 items-center justify-center rounded-lg text-[10px] font-bold"
              style={{ background: "var(--vx-primary)", color: "#fff" }}
              aria-hidden
            >
              {BRAND.initial}
            </span>
            <p className="text-sm font-bold">{BRAND.name}</p>
          </div>
          <SidebarNav
            variant="mobile"
            permissions={user.permissions}
            tenantId={user.tenantId}
            userId={user.sub}
          />
        </div>
        <main className="min-h-0 flex-1 p-4 lg:p-6" style={{ background: "var(--vx-page)" }}>
          {forbidden ? (
            <div className="vx-card mx-auto max-w-xl p-6">
              <h1 className="text-lg font-bold">Sem permissão</h1>
              <p className="mt-2 text-sm vx-muted">
                Seu perfil não tem acesso a esta área. Fale com o administrador da organização.
              </p>
            </div>
          ) : (
            children
          )}
        </main>
      </div>
    </div>
  );
}
