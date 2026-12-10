"use client";

import { useDroppable } from "@dnd-kit/core";
import {
  SortableContext,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DealSummary, DealStage } from "@/lib/types";
import { salesFunnelStageAccent } from "@/lib/sales-funnel-stage-surfaces";
import { billingStageMeta } from "@/lib/billing-collection.constants";
import { funnelBoardCopy, type FunnelBoardKind } from "@/lib/funnel-board-kind";
import { useResolvedFunnelBoardKind } from "@/lib/use-funnel-board-kind";
import { DealCard } from "./deal-card";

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

  return (
    <section
      ref={setNodeRef}
      className={`flex h-full flex-col rounded-3xl border bg-slate-950/40 ${
        compactLayout
          ? "w-[200px] min-w-[180px] max-w-[220px] shrink-0"
          : "min-w-[280px] max-w-[320px]"
      } ${isOver ? "border-emerald-400/50 ring-1 ring-emerald-400/20" : "border-slate-800"}`}
      aria-label={`Coluna ${stage.name}`}
    >
      <header
        className={`flex items-center justify-between gap-2 border-b border-slate-800 ${
          compactLayout ? "px-2.5 py-2" : "px-4 py-3"
        }`}
        style={
          stageAccent
            ? { borderTop: `3px solid ${stageAccent}` }
            : stage.color
              ? { borderTop: `3px solid ${stage.color}` }
              : undefined
        }
      >
        <div>
          <h2 className="font-semibold text-white">{stage.name}</h2>
          {stageHelp ? <p className="text-xs text-slate-500">{stageHelp}</p> : null}
          <p className="text-xs text-slate-500">{copy.columnCount(stage.count)}</p>
        </div>
        <Button
          size="sm"
          variant="ghost"
          aria-label={copy.columnCreateAria(stage.name)}
          onClick={() => onCreateInStage(stage.id)}
        >
          <Plus size={16} />
        </Button>
      </header>

      <SortableContext
        items={stage.deals.map((deal) => deal.id)}
        strategy={verticalListSortingStrategy}
      >
        <div className={`flex-1 overflow-y-auto ${compactLayout ? "space-y-2 p-2" : "space-y-3 p-3"}`}>
          {stage.deals.length === 0 ? (
            <p className={`rounded-2xl border border-dashed border-slate-800 px-3 text-center text-sm text-slate-500 ${
              compactLayout ? "min-h-[4.5rem] py-5" : "py-6"
            }`}>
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

      <div className={`border-t border-slate-800 ${compactLayout ? "p-2" : "p-3"}`}>
        <button
          type="button"
          className={`flex w-full items-center gap-2 rounded-xl text-sm text-slate-400 transition hover:bg-slate-900 hover:text-white ${
            compactLayout ? "px-2 py-1.5" : "px-3 py-2"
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
    <div className="overflow-x-auto pb-2">
      <div className={`flex ${compactLayout ? "min-h-[360px] gap-2.5" : "min-h-[520px] gap-4"}`}>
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
