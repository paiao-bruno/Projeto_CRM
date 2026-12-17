"use client";

import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from "react";
import { useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { CalendarClock, ChevronDown, ChevronUp, GripVertical, MoreHorizontal } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { DealSummary, DealStage } from "@/lib/types";
import {
  formatCurrency,
  isOverdue,
  ownerLabel,
  priorityLabels,
  priorityVariant,
} from "@/lib/sales-funnel-utils";
import { salesFunnelStageAccent } from "@/lib/sales-funnel-stage-surfaces";
import { cn } from "@/lib/utils";
import "./sales-funnel-board.css";
import { CampaignSelect } from "@/components/campaigns/campaign-select";
import { useAuth } from "@/components/auth-provider";
import { showsCommercialAttribution, type FunnelBoardKind } from "@/lib/funnel-board-kind";
import { useResolvedFunnelBoardKind } from "@/lib/use-funnel-board-kind";

type SalesDealCollapseApi = {
  isCollapsed: (id: string) => boolean;
  toggle: (id: string) => void;
};

const SalesDealCollapseContext = createContext<SalesDealCollapseApi | null>(null);

export function SalesDealCollapseProvider({ children }: { children: ReactNode }) {
  const [ids, setIds] = useState<Set<string>>(() => new Set());
  const toggle = useCallback((id: string) => {
    setIds((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);
  const value = useMemo<SalesDealCollapseApi>(
    () => ({
      isCollapsed: (id: string) => ids.has(id),
      toggle,
    }),
    [ids, toggle],
  );
  return <SalesDealCollapseContext.Provider value={value}>{children}</SalesDealCollapseContext.Provider>;
}

type DealCardProps = {
  deal: DealSummary;
  stages: DealStage[];
  kind?: FunnelBoardKind;
  onOpen: (deal: DealSummary) => void;
  onMoveToStage: (deal: DealSummary, stageId: string) => void;
  onMarkLost: (deal: DealSummary) => void;
  onArchive: (deal: DealSummary) => void;
  onChangeCampaign?: (deal: DealSummary, campaignId: string | null) => Promise<void>;
  campaignSaving?: boolean;
  dragging?: boolean;
  compactLayout?: boolean;
};

export function DealCard({
  deal,
  stages,
  kind,
  onOpen,
  onMoveToStage,
  onMarkLost,
  onArchive,
  onChangeCampaign,
  campaignSaving = false,
  dragging = false,
  compactLayout = false,
}: DealCardProps) {
  const resolvedKind = useResolvedFunnelBoardKind(kind);
  const { token } = useAuth();
  const [pickerOpen, setPickerOpen] = useState(false);
  const [localError, setLocalError] = useState("");
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } =
    useSortable({ id: deal.id, data: { type: "deal", deal } });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
  };

  const overdue = isOverdue(deal);
  const stageAccent = salesFunnelStageAccent(deal.stage.code, deal.stage.name);
  const collapse = useContext(SalesDealCollapseContext);
  const collapsible = resolvedKind === "sales";
  const collapsed = Boolean(collapsible && collapse?.isCollapsed(deal.id));
  const bodyId = `deal-card-body-${deal.id}`;
  const handleListeners = collapsed ? undefined : listeners;
  const handleAttributes = collapsed ? undefined : attributes;
  const surfaceListeners = collapsed ? listeners : undefined;
  const surfaceAttributes = collapsed ? attributes : undefined;

  return (
    <article
      ref={setNodeRef}
      style={{
        ...style,
        ...(stageAccent
          ? {
              ["--stage-color" as string]: stageAccent,
              borderWidth: 1,
              borderStyle: "solid",
              borderColor: stageAccent,
            }
          : {}),
      }}
      className={cn(
        "rounded-2xl border shadow-sm transition",
        compactLayout ? "p-2.5" : "p-3",
        stageAccent ? "sf-dimensional-card" : "border-slate-800 bg-slate-900/80",
        (isDragging || dragging) && "opacity-60 ring-2 ring-emerald-400/40",
      )}
      data-deal-id={deal.id}
      data-collapsed={collapsed ? "true" : undefined}
      {...surfaceAttributes}
      {...surfaceListeners}
    >
      {collapsible && collapsed ? (
          <div className="flex items-center gap-2">
            <h3
              className={cn("min-w-0 flex-1 truncate font-semibold leading-tight text-white", compactLayout && "text-sm")}
              title={deal.title}
            >
              {deal.title}
            </h3>
            <button
              type="button"
              className="shrink-0 rounded p-1 text-slate-500 hover:bg-slate-800 hover:text-white"
              aria-expanded={false}
              aria-controls={bodyId}
              aria-label="Expandir cartão"
              onPointerDown={(event) => event.stopPropagation()}
              onClick={(event) => {
                event.stopPropagation();
                collapse?.toggle(deal.id);
              }}
            >
              <ChevronDown size={16} />
            </button>
          </div>
        ) : (
          <>
          <div className={`flex items-start gap-2 ${compactLayout ? "mb-1.5" : "mb-2"}`}>
        <button
          type="button"
          className={cn(
            "mt-0.5 rounded text-slate-500 hover:bg-slate-800 hover:text-slate-300",
            compactLayout ? "p-0.5 opacity-50" : "p-1",
          )}
          aria-label="Arrastar oportunidade"
          {...handleAttributes}
          {...handleListeners}
        >
          <GripVertical size={compactLayout ? 12 : 14} />
        </button>
        <button
          type="button"
          className="min-w-0 flex-1 text-left"
          onClick={() => onOpen(deal)}
        >
          <h3 className={cn("font-semibold leading-tight text-white", compactLayout && "text-sm")}>{deal.title}</h3>
          <p className={`text-xs text-slate-400 ${compactLayout ? "mt-0.5" : "mt-1"}`}>{ownerLabel(deal)}</p>
        </button>
        <details className="relative">
          <summary className="list-none cursor-pointer rounded p-1 text-slate-500 hover:bg-slate-800 hover:text-white">
            <MoreHorizontal size={16} />
          </summary>
          <div className="absolute right-0 z-20 mt-1 min-w-44 rounded-xl border border-slate-800 bg-slate-950 p-1 shadow-xl">
            <button
              type="button"
              className="block w-full rounded-lg px-3 py-2 text-left text-sm text-slate-300 hover:bg-slate-900"
              onClick={() => onOpen(deal)}
            >
              Ver detalhes
            </button>
            {stages.map((stage) => (
              <button
                key={stage.id}
                type="button"
                className="block w-full rounded-lg px-3 py-2 text-left text-sm text-slate-300 hover:bg-slate-900 disabled:opacity-40"
                disabled={stage.id === deal.stage.id}
                onClick={() => onMoveToStage(deal, stage.id)}
              >
                Mover para {stage.name}
              </button>
            ))}
            <button
              type="button"
              className="block w-full rounded-lg px-3 py-2 text-left text-sm text-amber-300 hover:bg-slate-900"
              onClick={() => onMarkLost(deal)}
            >
              Marcar como perdida
            </button>
            <button
              type="button"
              className="block w-full rounded-lg px-3 py-2 text-left text-sm text-red-300 hover:bg-slate-900"
              onClick={() => onArchive(deal)}
            >
              Arquivar
            </button>
          </div>
        </details>
        {collapsible ? (
          <button
            type="button"
            className="mt-0.5 shrink-0 rounded p-1 text-slate-500 hover:bg-slate-800 hover:text-white"
            aria-expanded={true}
            aria-controls={bodyId}
            aria-label="Recolher cartão"
            onPointerDown={(event) => event.stopPropagation()}
            onClick={(event) => {
              event.stopPropagation();
              collapse?.toggle(deal.id);
            }}
          >
            <ChevronUp size={16} />
          </button>
        ) : null}
      </div>

      <div id={collapsible ? bodyId : undefined}>
      <div className="flex flex-wrap items-center gap-2">
        <Badge variant={priorityVariant[deal.priority]}>{priorityLabels[deal.priority]}</Badge>
        {deal.entrySource ? (
          <span className="text-xs text-slate-500">{deal.entrySource}</span>
        ) : null}
        {resolvedKind === "billing" && deal.valueCents > 0 ? (
          <span className="text-xs font-medium text-emerald-300">
            {formatCurrency(deal.valueCents)}
          </span>
        ) : null}
      </div>

      {showsCommercialAttribution(resolvedKind) ? (
      <div
        className={compactLayout ? "mt-2" : "mt-3"}
        onPointerDown={(event) => event.stopPropagation()}
        onClick={(event) => event.stopPropagation()}
      >
        <p className="text-xs text-slate-500">
          Campanha:{" "}
          <span className={compactLayout ? "font-medium text-amber-300" : "text-slate-300"}>
            {deal.campaign?.name ?? "Sem campanha"}
          </span>
        </p>
        {onChangeCampaign ? (
          <div className="mt-1">
            <button
              type="button"
              className="text-xs font-semibold text-amber-300 underline-offset-2 hover:underline disabled:opacity-50"
              aria-expanded={pickerOpen}
              aria-label="Alterar campanha da oportunidade"
              disabled={campaignSaving}
              onClick={() => setPickerOpen((open) => !open)}
            >
              {campaignSaving ? "Salvando campanha..." : pickerOpen ? "Fechar seletor" : "Alterar campanha"}
            </button>
            {pickerOpen ? (
              <div className="mt-2 rounded-xl border border-slate-800 bg-slate-950 p-2">
                <CampaignSelect
                  token={token}
                  compact
                  value={deal.campaignId ?? deal.campaign?.id ?? ""}
                  selected={deal.campaign ?? null}
                  disabled={campaignSaving}
                  onChange={async (campaignId) => {
                    setLocalError("");
                    try {
                      await onChangeCampaign(deal, campaignId || null);
                      setPickerOpen(false);
                    } catch (err) {
                      setLocalError(err instanceof Error ? err.message : "Não foi possível salvar a campanha.");
                    }
                  }}
                />
              </div>
            ) : null}
            {localError ? <p className="mt-1 text-xs text-red-400">{localError}</p> : null}
          </div>
        ) : null}
      </div>
      ) : null}

      <div className={`flex items-end justify-between gap-2 ${compactLayout ? "mt-1.5" : "mt-3"}`}>
        {deal.nextAction || deal.nextActionAt ? (
          <div
            className={cn(
              "flex min-w-0 flex-1 items-start gap-1.5 text-xs",
              compactLayout ? "" : "rounded-xl bg-slate-950/70 px-2.5 py-2",
              overdue ? "text-amber-300" : "text-slate-400",
            )}
          >
            <CalendarClock size={14} className="mt-0.5 shrink-0" />
            <div className="min-w-0">
              {deal.nextAction && !compactLayout ? <p>{deal.nextAction}</p> : null}
              {deal.nextActionAt ? (
                <p className={compactLayout ? "" : "mt-0.5 opacity-80"}>
                  {new Date(deal.nextActionAt).toLocaleString("pt-BR", {
                    day: "2-digit",
                    month: "2-digit",
                    year: "numeric",
                    hour: "2-digit",
                    minute: "2-digit",
                  })}
                </p>
              ) : deal.nextAction ? (
                <p>{deal.nextAction}</p>
              ) : null}
            </div>
          </div>
        ) : (
          <span className={cn("min-w-0 flex-1", compactLayout && "text-xs text-slate-500")}>
            {compactLayout ? "—" : null}
          </span>
        )}
        <Button
          size="sm"
          variant="ghost"
          className={
            compactLayout
              ? "h-auto shrink-0 px-0 py-0 text-xs font-semibold text-amber-300 hover:bg-transparent hover:text-amber-200"
              : "h-7 shrink-0 px-2 text-xs"
          }
          onClick={() => onOpen(deal)}
        >
          Abrir
        </Button>
      </div>
      </div>
          </>
        )
      }
    </article>
  );
}
