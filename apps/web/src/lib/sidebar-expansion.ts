import type { NavGroupId } from "./feature-flags";
import { NAV_GROUPS } from "./feature-flags";

export const SIDEBAR_EXPANSION_VERSION = 1;
export const SIDEBAR_STORAGE_PREFIX = "webplus.nav.groups";

export type SidebarExpansionState = Record<NavGroupId, boolean>;

export function emptyExpansionState(): SidebarExpansionState {
  return {
    commercial: false,
    finance: false,
    operations: false,
    admin: false,
  };
}

export function sidebarStorageKey(tenantId?: string | null, userId?: string | null) {
  const tenant = tenantId?.trim() || "unknown-tenant";
  const user = userId?.trim() || "unknown-user";
  return `${SIDEBAR_STORAGE_PREFIX}.v${SIDEBAR_EXPANSION_VERSION}:${tenant}:${user}`;
}

export function parseSidebarExpansion(raw: unknown): SidebarExpansionState {
  const defaults = emptyExpansionState();
  if (!raw || typeof raw !== "object") return defaults;
  const record = raw as { v?: unknown; groups?: unknown };
  if (record.v !== SIDEBAR_EXPANSION_VERSION) return defaults;
  if (!record.groups || typeof record.groups !== "object") return defaults;
  const groups = record.groups as Record<string, unknown>;
  const next = { ...defaults };
  for (const group of NAV_GROUPS) {
    if (typeof groups[group.id] === "boolean") next[group.id] = groups[group.id] as boolean;
  }
  return next;
}

export function serializeSidebarExpansion(state: SidebarExpansionState) {
  return JSON.stringify({ v: SIDEBAR_EXPANSION_VERSION, groups: state });
}

export type SidebarStorage = {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
};

const memoryFallback = new Map<string, string>();

export function readSidebarExpansion(key: string, storage?: SidebarStorage | null): SidebarExpansionState {
  try {
    const raw = storage ? storage.getItem(key) : memoryFallback.get(key) ?? null;
    if (!raw) return emptyExpansionState();
    return parseSidebarExpansion(JSON.parse(raw));
  } catch {
    return emptyExpansionState();
  }
}

export function writeSidebarExpansion(
  key: string,
  state: SidebarExpansionState,
  storage?: SidebarStorage | null,
): boolean {
  const payload = serializeSidebarExpansion(state);
  try {
    if (storage) storage.setItem(key, payload);
    else memoryFallback.set(key, payload);
    return true;
  } catch {
    memoryFallback.set(key, payload);
    return false;
  }
}

export function browserLocalStorage(): SidebarStorage | null {
  if (typeof window === "undefined") return null;
  try {
    const { localStorage } = window;
    const probe = "__webplus_nav_probe__";
    localStorage.setItem(probe, "1");
    localStorage.removeItem(probe);
    return localStorage;
  } catch {
    return null;
  }
}
