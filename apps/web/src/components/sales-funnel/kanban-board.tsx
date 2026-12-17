"use client";

import { useDroppable } from "@dnd-kit/core";
import {
  SortableContext,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import type { CSSProperties } from "react";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DealSummary, DealStage } from "@/lib/types";
import { salesFunnelStageAccent } from "@/lib/sales-funnel-stage-surfaces";
import { billingStageMeta } from "@/lib/billing-collection.constants";
import { funnelBoardCopy, type FunnelBoardKind } from "@/lib/funnel-board-kind";
import { useResolvedFunnelBoardKind } from "@/lib/use-funnel-board-kind";
import { DealCard } from "./deal-card";
import "./sales-funnel-board.css";

type KanbanColumnProps = {
  stage: DealStage & { deals: DealSummary[]; count: number };
  allStages: DealStage[];
  kind?: FunnelBoardKind;
  onCreateInStage: (stageId: string) => void;
  onOpenDeal: (deal: DealSummary) => void;
  onMoveToStage: (deal: DealSummary, stageId: string) => void;
  onMarkLost: (deal: DealSummary) => void;
  onArchive: (deal: DealSummary) => void;
  onChangeCampaign?: (deal: DealSummary, campaignId: string | null) => Promise<void>;
  campaignSavingId?: string | null;
  compactLayout?: boolean;
};

function KanbanColumn({
  stage,
  allStages,
  kind,
  onCreateInStage,
  onOpenDeal,
  onMoveToStage,
  onMarkLost,
  onArchive,
  onChangeCampaign,
  campaignSavingId,
  compactLayout = false,
}: KanbanColumnProps) {
  const resolvedKind = useResolvedFunnelBoardKind(kind);
  const copy = funnelBoardCopy(resolvedKind);
  const stageHelp = billingStageMeta(stage.code, stage.name)?.description;
  const { setNodeRef, isOver } = useDroppable({
    id: stage.id,
    data: { type: "stage", stage },
  });
  const stageAccent = salesFunnelStageAccent(stage.code, stage.name);

  const stageColor = stageAccent ?? stage.color ?? undefined;

  return (
    <section
      ref={setNodeRef}
      className={`relative flex h-full flex-col border ${
        compactLayout
          ? "sf-kanban-column rounded-2xl"
          : "sf-dimensional-column min-w-[280px] max-w-[320px] rounded-3xl bg-slate-950/40"
      } ${isOver ? "border-emerald-400/50 ring-1 ring-emerald-400/20" : "border-slate-800"}`}
      style={stageColor ? ({ "--stage-color": stageColor } as CSSProperties) : undefined}
      aria-label={`Coluna ${stage.name}`}
    >
      {compactLayout && stageColor ? (
        <div
          className="sf-kanban-stage-bar pointer-events-none absolute inset-x-0 top-0 h-1 rounded-t-2xl"
          aria-hidden
        />
      ) : null}
      <header
        className={`flex items-center justify-between gap-2 border-b border-slate-800 ${
          compactLayout ? "px-3 py-2.5" : "px-4 py-3"
        }`}
        style={
          compactLayout
            ? undefined
            : stageColor
              ? {
                  borderTop: `3px solid ${stageColor}`,
                  boxShadow: `0 0 8px color-mix(in srgb, ${stageColor} 18%, transparent)`,
                }
              : undefined
        }
      >
        <div className="min-w-0">
          <h2 className={`font-semibold leading-tight text-white ${compactLayout ? "text-sm" : ""}`}>
            {stage.name}
          </h2>
          {!compactLayout && stageHelp ? <p className="text-xs text-slate-500">{stageHelp}</p> : null}
          <p className="text-xs text-slate-500">{copy.columnCount(stage.count)}</p>
        </div>
        <Button
          size="sm"
          variant="ghost"
          aria-label={copy.columnCreateAria(stage.name)}
          className={compactLayout ? "h-7 w-7 shrink-0 p-0 text-[var(--vx-primary)] hover:text-[var(--vx-primary)]" : undefined}
          onClick={() => onCreateInStage(stage.id)}
        >
          <Plus size={16} />
        </Button>
      </header>

      <SortableContext
        items={stage.deals.map((deal) => deal.id)}
        strategy={verticalListSortingStrategy}
      >
        <div
          className={`flex-1 ${
            compactLayout ? "space-y-2 overflow-visible p-2" : "space-y-3 overflow-y-auto p-3"
          }`}
        >
          {stage.deals.length === 0 ? (
            <p
              className={
                compactLayout
                  ? "rounded-xl border border-dashed border-slate-700 px-2 py-3 text-center text-xs leading-snug text-slate-500"
                  : "rounded-2xl border border-dashed border-slate-800 px-3 py-6 text-center text-sm text-slate-500"
              }
            >
              {copy.emptyColumn}
            </p>
          ) : (
            stage.deals.map((deal) => (
              <DealCard
                key={deal.id}
                deal={deal}
                kind={kind}
                stages={allStages}
                onOpen={onOpenDeal}
                onMoveToStage={onMoveToStage}
                onMarkLost={onMarkLost}
                onArchive={onArchive}
                onChangeCampaign={onChangeCampaign}
                campaignSaving={campaignSavingId === deal.id}
                compactLayout={compactLayout}
              />
            ))
          )}
        </div>
      </SortableContext>

      <div className={compactLayout ? "p-1.5" : "border-t border-slate-800 p-3"}>
        <button
          type="button"
          className={`flex w-full items-center gap-2 rounded-xl text-slate-400 transition hover:bg-slate-900 hover:text-white ${
            compactLayout ? "px-2 py-1 text-xs" : "px-3 py-2 text-sm"
          }`}
          onClick={() => onCreateInStage(stage.id)}
        >
          <Plus size={16} />
          Adicionar cartão
        </button>
      </div>
    </section>
  );
}

type KanbanBoardProps = {
  stages: Array<DealStage & { deals: DealSummary[]; count: number }>;
  kind?: FunnelBoardKind;
  onCreateInStage: (stageId: string) => void;
  onOpenDeal: (deal: DealSummary) => void;
  onMoveToStage: (deal: DealSummary, stageId: string) => void;
  onMarkLost: (deal: DealSummary) => void;
  onArchive: (deal: DealSummary) => void;
  onChangeCampaign?: (deal: DealSummary, campaignId: string | null) => Promise<void>;
  campaignSavingId?: string | null;
  compactLayout?: boolean;
};

export function KanbanBoard({
  stages,
  kind,
  onCreateInStage,
  onOpenDeal,
  onMoveToStage,
  onMarkLost,
  onArchive,
  onChangeCampaign,
  campaignSavingId,
  compactLayout = false,
}: KanbanBoardProps) {
  const allStages = stages.map(({ deals: _deals, count: _count, ...stage }) => stage);

  return (
    <div className="min-w-0 overflow-x-auto overflow-y-visible pb-1">
      <div
        className={compactLayout ? "sf-kanban" : "flex min-h-[520px] w-full items-stretch gap-4"}
        style={
          compactLayout
            ? {
                gridTemplateColumns: `repeat(${Math.max(stages.length, 1)}, minmax(180px, 1fr))`,
                minWidth: `min(100%, ${Math.max(stages.length, 1) * 180}px)`,
              }
            : undefined
        }
      >
        {stages.map((stage) => (
          <KanbanColumn
            key={stage.id}
            stage={stage}
            kind={kind}
            allStages={allStages}
            onCreateInStage={onCreateInStage}
            onOpenDeal={onOpenDeal}
            onMoveToStage={onMoveToStage}
            onMarkLost={onMarkLost}
            onArchive={onArchive}
            onChangeCampaign={onChangeCampaign}
            campaignSavingId={campaignSavingId}
            compactLayout={compactLayout}
          />
        ))}
      </div>
    </div>
  );
}
