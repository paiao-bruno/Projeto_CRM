"use client";

import { usePathname } from "next/navigation";
import { parseFunnelBoardKind, type FunnelBoardKind } from "./funnel-board-kind";

/** Régua em /billing-collection mesmo quando o modal compartilhado não recebe kind. */
export function useResolvedFunnelBoardKind(explicit?: FunnelBoardKind): FunnelBoardKind {
  const pathname = usePathname() ?? "";
  if (explicit) return explicit;
  if (pathname === "/billing-collection" || pathname.startsWith("/billing-collection/")) return "billing";
  return parseFunnelBoardKind(undefined);
}
