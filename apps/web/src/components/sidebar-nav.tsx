"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Bot,
  Briefcase,
  CalendarDays,
  ChevronDown,
  ChevronRight,
  Columns3,
  FileText,
  GitBranch,
  Hash,
  Headset,
  Inbox,
  Kanban,
  LayoutDashboard,
  Megaphone,
  Plug,
  Receipt,
  ScrollText,
  Search,
  Settings,
  UserCog,
  Users,
  Wallet,
  type LucideIcon,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  buildVisibleNav,
  findActiveNavItem,
  groupIdForPath,
  isNavItemActive,
  type NavGroupId,
  type NavItem,
} from "@/lib/feature-flags";
import {
  browserLocalStorage,
  emptyExpansionState,
  readSidebarExpansion,
  sidebarStorageKey,
  writeSidebarExpansion,
  type SidebarExpansionState,
} from "@/lib/sidebar-expansion";

const iconMap: Record<string, LucideIcon> = {
  LayoutDashboard,
  Inbox,
  Kanban,
  Users,
  FileText,
  Receipt,
  Bot,
  Plug,
  GitBranch,
  Megaphone,
  CalendarDays,
  Hash,
  Columns3,
  Search,
  UserCog,
  ScrollText,
  Wallet,
  Briefcase,
  Headset,
  Settings,
};

type SidebarNavProps = {
  permissions: readonly string[] | undefined;
  tenantId: string;
  userId: string;
  variant: "desktop" | "mobile";
};

function NavLink({
  item,
  pathname,
  onNavigate,
}: {
  item: NavItem;
  pathname: string;
  onNavigate?: () => void;
}) {
  const Icon = iconMap[item.icon] ?? LayoutDashboard;
  const active = isNavItemActive(pathname, item.href);
  return (
    <Link
      href={item.href}
      aria-current={active ? "page" : undefined}
      onClick={onNavigate}
      className="flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-semibold"
      style={
        active
          ? { background: "var(--vx-selected)", color: "var(--vx-primary)" }
          : { color: "var(--vx-muted)" }
      }
    >
      <Icon size={17} aria-hidden />
      <span className="min-w-0 whitespace-normal leading-tight">{item.label}</span>
    </Link>
  );
}

export function SidebarNav({ permissions, tenantId, userId, variant }: SidebarNavProps) {
  const pathname = usePathname() ?? "";
  const visible = useMemo(() => buildVisibleNav(process.env, permissions), [permissions]);
  const storageKey = sidebarStorageKey(tenantId, userId);
  const [expanded, setExpanded] = useState<SidebarExpansionState>(emptyExpansionState);
  const [ready, setReady] = useState(false);
  const prevPath = useRef<string | null>(null);
  const headerRefs = useRef<Partial<Record<NavGroupId, HTMLButtonElement | null>>>({});

  useEffect(() => {
    const stored = readSidebarExpansion(storageKey, browserLocalStorage());
    setExpanded(stored);
    setReady(true);
    prevPath.current = null;
  }, [storageKey]);

  function commit(next: SidebarExpansionState | ((current: SidebarExpansionState) => SidebarExpansionState)) {
    setExpanded((current) => {
      const resolved = typeof next === "function" ? next(current) : next;
      writeSidebarExpansion(storageKey, resolved, browserLocalStorage());
      return resolved;
    });
  }

  useEffect(() => {
    if (!ready) return;
    const isLoad = prevPath.current === null;
    const pathChanged = prevPath.current !== null && prevPath.current !== pathname;
    prevPath.current = pathname;
    if (!isLoad && !pathChanged) return;
    const groupId = groupIdForPath(pathname);
    const allowed = visible.groups.some((group) => group.id === groupId);
    if (!groupId || !allowed) return;
    commit((current) => {
      if (current[groupId]) return current;
      return { ...current, [groupId]: true };
    });
  }, [ready, pathname, visible.groups, storageKey]);

  const activeGroupId = groupIdForPath(pathname);
  const activeItem = findActiveNavItem(pathname);

  function toggleGroup(id: NavGroupId) {
    const willClose = expanded[id];
    commit((current) => ({ ...current, [id]: !current[id] }));
    if (willClose) {
      const list = document.getElementById(`nav-group-${variant}-${id}`);
      if (list && document.activeElement && list.contains(document.activeElement)) {
        headerRefs.current[id]?.focus();
      }
    }
  }

  function expandAll() {
    commit((current) => {
      const next = { ...current };
      for (const group of visible.groups) next[group.id] = true;
      return next;
    });
  }

  function collapseAll() {
    commit((current) => {
      const next = { ...current };
      for (const group of visible.groups) next[group.id] = false;
      return next;
    });
  }

  const motion =
    "motion-safe:transition-[opacity,transform] motion-safe:duration-200 motion-reduce:transition-none";

  const wrapClass =
    variant === "desktop"
      ? `flex min-h-0 flex-1 flex-col ${motion}`
      : `flex max-h-56 flex-col ${motion}`;

  return (
    <div className={wrapClass}>
      {visible.groups.length > 0 ? (
        <div className="mb-2 flex gap-2 px-1">
          <button
            type="button"
            className="rounded-md px-2 py-1 text-[11px] font-semibold underline-offset-2 hover:underline"
            style={{ color: "var(--vx-muted)" }}
            onClick={expandAll}
          >
            Expandir tudo
          </button>
          <button
            type="button"
            className="rounded-md px-2 py-1 text-[11px] font-semibold underline-offset-2 hover:underline"
            style={{ color: "var(--vx-muted)" }}
            onClick={collapseAll}
          >
            Recolher tudo
          </button>
        </div>
      ) : null}

      <nav
        aria-label={variant === "desktop" ? "Principal" : "Principal (mobile)"}
        className={
          variant === "desktop"
            ? "min-h-0 flex-1 space-y-1 overflow-y-auto"
            : "flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto"
        }
      >
        <ul className="space-y-1">
          {visible.independents.map((item) => (
            <li key={item.href}>
              <NavLink item={item} pathname={pathname} />
            </li>
          ))}
        </ul>

        {visible.groups.map((group) => {
          const open = expanded[group.id];
          const GroupIcon = iconMap[group.icon] ?? Briefcase;
          const headingActive = activeGroupId === group.id;
          const panelId = `nav-group-${variant}-${group.id}`;
          const buttonId = `nav-group-btn-${variant}-${group.id}`;
          return (
            <div key={group.id} className="pt-1">
              <button
                ref={(node) => {
                  headerRefs.current[group.id] = node;
                }}
                type="button"
                id={buttonId}
                aria-expanded={open}
                aria-controls={panelId}
                onClick={() => toggleGroup(group.id)}
                className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm font-semibold focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2"
                style={
                  headingActive
                    ? { background: "var(--vx-selected)", color: "var(--vx-primary)" }
                    : { color: "var(--vx-muted)" }
                }
              >
                <GroupIcon size={17} aria-hidden className="shrink-0" />
                <span className="min-w-0 flex-1 whitespace-normal leading-tight">{group.label}</span>
                {open ? (
                  <ChevronDown size={16} aria-hidden className="shrink-0" />
                ) : (
                  <ChevronRight size={16} aria-hidden className="shrink-0" />
                )}
              </button>
              {open ? (
                <ul
                  id={panelId}
                  aria-labelledby={buttonId}
                  className="ml-3 space-y-0.5 border-l py-1 pl-2"
                  style={{ borderColor: "var(--vx-border)" }}
                >
                  {group.items.map((item) => (
                    <li key={item.href}>
                      <NavLink item={item} pathname={pathname} />
                    </li>
                  ))}
                </ul>
              ) : null}
            </div>
          );
        })}

        {visible.extras.length > 0 ? (
          <ul className="mt-1 space-y-1">
            {visible.extras.map((item) => (
              <li key={item.href}>
                <NavLink item={item} pathname={pathname} />
              </li>
            ))}
          </ul>
        ) : null}
      </nav>
      <span className="sr-only">{activeItem ? `Página atual: ${activeItem.label}` : ""}</span>
    </div>
  );
}
