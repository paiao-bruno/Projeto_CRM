"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  DndContext,
  DragEndEvent,
  DragOverlay,
  DragStartEvent,
  KeyboardSensor,
  PointerSensor,
  closestCorners,
  useSensor,
  useSensors,
} from "@dnd-kit/core";
import { sortableKeyboardCoordinates } from "@dnd-kit/sortable";
import { Plus } from "lucide-react";
import { useAuth } from "@/components/auth-provider";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { KanbanBoard } from "@/components/sales-funnel/kanban-board";
import { DealCard, SalesDealCollapseProvider } from "@/components/sales-funnel/deal-card";
import {
  DealDetailDialog,
  DealFormDialog,
  MarkLostDialog,
} from "@/components/sales-funnel/deal-dialog";
import { FiltersBar } from "@/components/sales-funnel/filters-bar";
import { MetricsPanel } from "@/components/sales-funnel/metrics-panel";
import { ViewTabs, type SalesFunnelView } from "@/components/sales-funnel/view-tabs";
import "@/components/sales-funnel/sales-funnel-board.css";
import { formatPercent } from "@/lib/sales-funnel-utils";
import { funnelBoardCopy, showsCommercialAttribution, type FunnelBoardKind } from "@/lib/funnel-board-kind";
import { api } from "@/lib/api";
import { buildFilterQuery } from "@/lib/sales-funnel-utils";
import {
  DealDetail,
  DealSummary,
  SalesFunnelBoard,
  SalesFunnelFilters,
  SalesFunnelMetrics,
  TenantMemberSummary,
} from "@/lib/types";

function cloneBoard(board: SalesFunnelBoard): SalesFunnelBoard {
  return {
    ...board,
    stages: board.stages.map((stage) => ({
      ...stage,
      deals: [...stage.deals],
    })),
  };
}

function applyLocalMove(
  board: SalesFunnelBoard,
  dealId: string,
  targetStageId: string,
  targetPosition: number,
): SalesFunnelBoard {
  const next = cloneBoard(board);
  let movingDeal: DealSummary | undefined;

  for (const stage of next.stages) {
    const index = stage.deals.findIndex((deal) => deal.id === dealId);
    if (index >= 0) {
      movingDeal = stage.deals.splice(index, 1)[0];
      stage.count = stage.deals.length;
      break;
    }
  }

  if (!movingDeal) return board;

  const targetStage = next.stages.find((stage) => stage.id === targetStageId);
  if (!targetStage) return board;

  const updatedDeal = {
    ...movingDeal,
    stage: {
      id: targetStage.id,
      name: targetStage.name,
      code: targetStage.code,
      color: targetStage.color,
      position: targetStage.position,
    },
  };

  targetStage.deals.splice(Math.min(targetPosition, targetStage.deals.length), 0, updatedDeal);
  targetStage.count = targetStage.deals.length;
  return next;
}

export function FunnelWorkspace({ kind = "sales" }: { kind?: FunnelBoardKind }) {
  const { token, user } = useAuth();
  const createButtonRef = useRef<HTMLButtonElement>(null);
  const canDeleteDeal = Boolean(user?.permissions?.includes("sales_funnel.manage"));
  const copy = funnelBoardCopy(kind);
  const commercialFields = showsCommercialAttribution(kind);
  const [board, setBoard] = useState<SalesFunnelBoard | null>(null);
  const [metrics, setMetrics] = useState<SalesFunnelMetrics | null>(null);
  const [members, setMembers] = useState<TenantMemberSummary[]>([]);
  const [filters, setFilters] = useState<SalesFunnelFilters>({});
  const [loading, setLoading] = useState(true);
  const [metricsLoading, setMetricsLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [activeDeal, setActiveDeal] = useState<DealSummary | null>(null);
  const [view, setView] = useState<SalesFunnelView>("board");

  const [formOpen, setFormOpen] = useState(false);
  const [formMode, setFormMode] = useState<"create" | "edit">("create");
  const [formDeal, setFormDeal] = useState<DealSummary | null>(null);
  const [defaultStageId, setDefaultStageId] = useState<string | undefined>();
  const [formError, setFormError] = useState("");
  const [formSaving, setFormSaving] = useState(false);

  const [detailOpen, setDetailOpen] = useState(false);
  const [detailDeal, setDetailDeal] = useState<DealDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);

  const [lostOpen, setLostOpen] = useState(false);
  const [lostDeal, setLostDeal] = useState<DealSummary | null>(null);
  const [lostError, setLostError] = useState("");
  const [lostSaving, setLostSaving] = useState(false);
  const [paymentError, setPaymentError] = useState("");
  const [paymentSaving, setPaymentSaving] = useState(false);
  const [campaignSavingId, setCampaignSavingId] = useState<string | null>(null);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  const defaultStageCode = useMemo(() => {
    if (!defaultStageId || !board) return undefined;
    const code = board.stages.find((stage) => stage.id === defaultStageId)?.code ?? undefined;
    return code === "SUCESSO" ? "ATIVACAO" : code;
  }, [board, defaultStageId]);

  const loadBoard = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    setError("");
    try {
      const query = buildFilterQuery({
        ...(filters as Record<string, string | boolean | undefined>),
        ...(kind === "billing" ? { board: "billing" } : {}),
      });
      const data = await api.get<SalesFunnelBoard>(
        `/sales-funnel/board${query ? `?${query}` : ""}`,
        token,
      );
      setBoard(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : copy.loadError);
    } finally {
      setLoading(false);
    }
  }, [filters, token, kind, copy.loadError]);

  const loadMetrics = useCallback(async () => {
    if (!token) return;
    setMetricsLoading(true);
    try {
      const query = buildFilterQuery({
        ...(filters as Record<string, string | boolean | undefined>),
        ...(kind === "billing" ? { board: "billing" } : {}),
      });
      const data = await api.get<SalesFunnelMetrics>(
        `/sales-funnel/metrics${query ? `?${query}` : ""}`,
        token,
      );
      setMetrics(data);
    } catch {
      setMetrics(null);
    } finally {
      setMetricsLoading(false);
    }
  }, [filters, token, kind, copy.loadError]);

  const loadMembers = useCallback(async () => {
    if (!token) return;
    try {
      const data = await api.get<TenantMemberSummary[]>("/sales-funnel/members", token);
      setMembers(data);
    } catch {
      setMembers([]);
    }
  }, [token]);

  useEffect(() => {
    loadMembers().catch(() => undefined);
  }, [loadMembers]);

  useEffect(() => {
    loadBoard().catch(() => undefined);
    loadMetrics().catch(() => undefined);
  }, [loadBoard, loadMetrics]);

  async function openDealDetail(deal: DealSummary) {
    if (!token) return;
    setDetailOpen(true);
    setDetailLoading(true);
    setDetailDeal(null);
    try {
      const data = await api.get<DealDetail>(`/sales-funnel/deals/${deal.id}`, token);
      setDetailDeal(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro ao carregar detalhes.");
      setDetailOpen(false);
    } finally {
      setDetailLoading(false);
    }
  }

  async function persistMove(deal: DealSummary, stageId: string, position: number) {
    if (!token || !board) return;
    const snapshot = cloneBoard(board);
    setBoard(applyLocalMove(board, deal.id, stageId, position));
    setError("");

    try {
      await api.post(
        `/sales-funnel/deals/${deal.id}/move`,
        { stageId, position, version: deal.version },
        token,
      );
      await Promise.all([loadBoard(), loadMetrics()]);
    } catch (err) {
      setBoard(snapshot);
      setError(err instanceof Error ? err.message : copy.moveError);
    }
  }

  function handleDragStart(event: DragStartEvent) {
    const deal = board?.stages
      .flatMap((stage) => stage.deals)
      .find((item) => item.id === event.active.id);
    if (deal) setActiveDeal(deal);
  }

  function handleDragEnd(event: DragEndEvent) {
    setActiveDeal(null);
    if (!board || !event.over) return;

    const dealId = String(event.active.id);
    const deal = board.stages.flatMap((stage) => stage.deals).find((item) => item.id === dealId);
    if (!deal) return;

    const overData = event.over.data.current;
    const targetStageId =
      overData?.type === "stage"
        ? String(event.over.id)
        : board.stages.find((stage) => stage.deals.some((item) => item.id === event.over?.id))
            ?.id;

    if (!targetStageId) return;

    const targetStage = board.stages.find((stage) => stage.id === targetStageId);
    if (!targetStage) return;

    let targetPosition = targetStage.deals.length;
    if (overData?.type !== "stage") {
      const overIndex = targetStage.deals.findIndex((item) => item.id === event.over?.id);
      targetPosition = overIndex >= 0 ? overIndex : targetStage.deals.length;
    }

    if (deal.stage.id === targetStageId) {
      const currentIndex = targetStage.deals.findIndex((item) => item.id === deal.id);
      if (currentIndex === targetPosition) return;
    }

    void persistMove(deal, targetStageId, targetPosition);
  }

  async function handleCreate(payload: Record<string, unknown>) {
    if (!token) return;
    setFormSaving(true);
    setFormError("");
    try {
      await api.post("/sales-funnel/deals", payload, token);
      setFormOpen(false);
      await Promise.all([loadBoard(), loadMetrics()]);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : copy.createError);
      throw err;
    } finally {
      setFormSaving(false);
    }
  }

  async function handleUpdate(payload: Record<string, unknown>, version?: number) {
    if (!token || !formDeal) return;
    setFormSaving(true);
    setFormError("");
    try {
      await api.patch(`/sales-funnel/deals/${formDeal.id}`, { ...payload, version }, token);
      setFormOpen(false);
      await Promise.all([loadBoard(), loadMetrics()]);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : copy.saveError);
      throw err;
    } finally {
      setFormSaving(false);
    }
  }

  async function handleMarkLost(lossReason: string) {
    if (!token || !lostDeal) return;
    setLostSaving(true);
    setLostError("");
    try {
      await api.post(
        `/sales-funnel/deals/${lostDeal.id}/mark-lost`,
        { lossReason, version: lostDeal.version },
        token,
      );
      setLostOpen(false);
      await Promise.all([loadBoard(), loadMetrics()]);
    } catch (err) {
      setLostError(err instanceof Error ? err.message : copy.lostError);
      throw err;
    } finally {
      setLostSaving(false);
    }
  }

  async function handleRestore(deal: DealSummary) {
    if (!token) return;
    setError("");
    try {
      await api.post(`/sales-funnel/deals/${deal.id}/restore`, {}, token);
      setDetailOpen(false);
      await Promise.all([loadBoard(), loadMetrics()]);
    } catch (err) {
      setError(err instanceof Error ? err.message : copy.restoreError);
    }
  }

  async function handleDeleteDeal(deal: DealSummary) {
    if (!token) return;
    setError("");
    setNotice("");
    const path =
      kind === "billing"
        ? `/sales-funnel/deals/${deal.id}?board=billing`
        : `/sales-funnel/deals/${deal.id}`;
    await api.delete(path, token);
    setDetailOpen(false);
    setDetailDeal(null);
    await Promise.all([loadBoard(), loadMetrics()]);
    if (kind === "billing") {
      setNotice("Cartão excluído com sucesso. O cartão foi removido definitivamente da Régua de Cobranças.");
    }
    queueMicrotask(() => createButtonRef.current?.focus());
  }

  async function handleArchive(deal: DealSummary) {
    if (!token) return;
    if (!window.confirm(copy.archiveConfirm(deal.title))) return;
    setError("");
    try {
      await api.post(`/sales-funnel/deals/${deal.id}/archive`, {}, token);
      await Promise.all([loadBoard(), loadMetrics()]);
    } catch (err) {
      setError(err instanceof Error ? err.message : copy.archiveError);
    }
  }

  function openCreate(stageId?: string) {
    setFormMode("create");
    setFormDeal(null);
    setDefaultStageId(stageId);
    setFormError("");
    setFormOpen(true);
  }

  function openEdit(deal: DealSummary) {
    setFormMode("edit");
    setFormDeal(deal);
    setDetailOpen(false);
    setFormError("");
    setFormOpen(true);
  }

  const totalDeals = board?.stages.reduce((sum, stage) => sum + stage.count, 0) ?? 0;

  return (
    <SalesDealCollapseProvider>
    <div className={kind === "sales" ? "space-y-6 p-0" : "space-y-6 p-4 lg:p-8"}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className={`font-bold tracking-tight text-white ${kind === "sales" ? "text-[1.75rem] leading-8" : "text-3xl"}`}>{copy.pageTitle}</h1>
          <p className="mt-1 text-sm text-slate-400">
            {copy.pageSubtitle}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {kind === "sales" ? <ViewTabs view={view} onChange={setView} /> : null}
          <Badge
            variant={kind === "sales" ? "slate" : "blue"}
            className={kind === "sales" ? "rounded-full px-3 py-1.5" : undefined}
          >
            {copy.badgeLabel(totalDeals)}
          </Badge>
          <Button ref={createButtonRef} onClick={() => openCreate()}>
            <Plus size={16} />
            {copy.createButton}
          </Button>
        </div>
      </div>

      <FiltersBar
        compact={kind === "billing"}
        boardDensity={kind === "sales" && view === "board"}
        filters={filters}
        members={members}
        onChange={setFilters}
        onRefresh={() => {
          void loadBoard();
          void loadMetrics();
        }}
        loading={loading}
      />

      {error ? (
        <div className="rounded-2xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-300">
          {error}
        </div>
      ) : null}

      {notice ? (
        <div className="rounded-2xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-200" role="status">
          {notice}
        </div>
      ) : null}

      {kind === "billing" && view === "board" && metrics && !metricsLoading ? (
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
          {[
            { label: "Abertas", value: String(metrics.totals.open) },
            { label: "Ativadas", value: "Indisponível" },
            { label: "Sucessos", value: "Indisponível" },
            { label: "Conversão em ativação", value: "Indisponível" },
          ].map((item) => (
            <div
              key={item.label}
              className="rounded-2xl border border-slate-800 bg-slate-950/50 px-4 py-3"
            >
              <p className="text-xs text-slate-500">{item.label}</p>
              <p className="mt-1 text-lg font-semibold text-white">{item.value}</p>
            </div>
          ))}
        </div>
      ) : null}

      {view === "metrics" ? (
        <div id="funnel-panel-metrics" role="tabpanel" aria-labelledby="funnel-tab-metrics">
        <MetricsPanel
          metrics={metrics}
          loading={metricsLoading}
          showEstimatedValue={false}
          onSelectStage={(stageCode) => {
            setFilters((current) => ({ ...current, stageCode }));
            setView("board");
          }}
        />
        </div>
      ) : (
      <div id="funnel-panel-board" role="tabpanel" aria-labelledby="funnel-tab-board" className={kind === "sales" ? "space-y-7" : "space-y-4"}>
      {loading ? (
        <p className="text-sm text-slate-400">Carregando quadro...</p>
      ) : !board ? (
        <div className="rounded-3xl border border-dashed border-slate-800 px-6 py-16 text-center">
          <p className="text-lg font-medium text-white">{copy.emptyTitle}</p>
          <p className="mt-2 text-sm text-slate-400">
            {copy.emptyHint}
          </p>
          <Button className="mt-4" onClick={() => openCreate()}>
            {copy.emptyCta}
          </Button>
        </div>
      ) : (
        <DndContext
          sensors={sensors}
          collisionDetection={closestCorners}
          onDragStart={handleDragStart}
          onDragEnd={handleDragEnd}
        >
          <KanbanBoard
            stages={board.stages}
            kind={kind}
            compactLayout={kind === "sales"}
            onCreateInStage={(stageId) => openCreate(stageId)}
            onOpenDeal={(deal) => void openDealDetail(deal)}
            onMoveToStage={(deal, stageId) => {
              const stage = board.stages.find((item) => item.id === stageId);
              void persistMove(deal, stageId, stage?.deals.length ?? 0);
            }}
            onMarkLost={(deal) => {
              setLostDeal(deal);
              setLostError("");
              setLostOpen(true);
            }}
            onArchive={(deal) => void handleArchive(deal)}
            campaignSavingId={commercialFields ? campaignSavingId : undefined}
            onChangeCampaign={commercialFields ? async (deal, campaignId) => {
              if (!token) return;
              const snapshot = cloneBoard(board);
              setCampaignSavingId(deal.id);
              setError("");
              setBoard((current) => {
                if (!current) return current;
                const next = cloneBoard(current);
                for (const stage of next.stages) {
                  const index = stage.deals.findIndex((item) => item.id === deal.id);
                  if (index >= 0) {
                    stage.deals[index] = {
                      ...stage.deals[index],
                      campaignId,
                      campaign: campaignId ? stage.deals[index].campaign : null,
                    };
                    break;
                  }
                }
                return next;
              });
              try {
                const updated = await api.patch<DealSummary>(
                  `/sales-funnel/deals/${deal.id}`,
                  { campaignId, version: deal.version },
                  token,
                );
                setBoard((current) => {
                  if (!current) return current;
                  const next = cloneBoard(current);
                  for (const stage of next.stages) {
                    const index = stage.deals.findIndex((item) => item.id === deal.id);
                    if (index >= 0) {
                      stage.deals[index] = { ...stage.deals[index], ...updated };
                      break;
                    }
                  }
                  return next;
                });
              } catch (err) {
                setBoard(snapshot);
                setError(err instanceof Error ? err.message : "Não foi possível salvar a campanha.");
                throw err;
              } finally {
                setCampaignSavingId(null);
              }
            } : undefined}
          />
          <DragOverlay>
            {activeDeal ? (
              <div className={kind === "sales" ? "w-[min(100%,220px)]" : "w-[280px]"}>
                <DealCard
                  deal={activeDeal}
                  kind={kind}
                  stages={board.stages}
                  onOpen={() => undefined}
                  onMoveToStage={() => undefined}
                  onMarkLost={() => undefined}
                  onArchive={() => undefined}
                  dragging
                  compactLayout={kind === "sales"}
                />
              </div>
            ) : null}
          </DragOverlay>
        </DndContext>
      )}

      {kind === "sales" && metrics && !metricsLoading ? (
        <div className="sf-summary-grid">
          {[
            { label: "Abertas", value: String(metrics.totals.open) },
            { label: "Ativadas", value: String(metrics.totals.activatedInPeriod) },
            { label: "Sucessos", value: String(metrics.totals.successInPeriod ?? 0) },
            { label: "Conversão em ativação", value: formatPercent(metrics.totals.overallConversionRate) === "—" ? "sem base" : formatPercent(metrics.totals.overallConversionRate) },
          ].map((item) => (
            <div
              key={item.label}
              className="rounded-2xl border border-slate-800 bg-slate-950/40 px-5 py-4"
            >
              <p className="text-[15px] text-slate-400">{item.label}</p>
              <p className="mt-3 text-[1.75rem] font-semibold leading-none tracking-tight text-white">{item.value}</p>
            </div>
          ))}
        </div>
      ) : null}
      </div>
      )}

      <DealFormDialog
        open={formOpen}
        mode={formMode}
        kind={kind}
        initialDeal={formDeal}
        members={members}
        defaultStageCode={defaultStageCode}
        saving={formSaving}
        error={formError}
        onClose={() => setFormOpen(false)}
        onSubmit={async (payload, version) => {
          if (formMode === "create") {
            await handleCreate(payload);
          } else {
            await handleUpdate(payload, version);
          }
        }}
      />

      <DealDetailDialog
        open={detailOpen}
        kind={kind}
        deal={detailDeal}
        loading={detailLoading}
        onClose={() => setDetailOpen(false)}
        onEdit={openEdit}
        onRestore={(deal) => void handleRestore(deal)}
        canDelete={canDeleteDeal}
        onDelete={handleDeleteDeal}
        paymentError={paymentError}
        paymentSaving={paymentSaving}
        onConfirmPayment={async (payload) => {
          if (!token || !detailDeal) return;
          setPaymentSaving(true);
          setPaymentError("");
          try {
            const updated = await api.post<DealDetail>(
              `/sales-funnel/deals/${detailDeal.id}/confirm-payment`,
              payload,
              token,
            );
            setDetailDeal(updated);
            await Promise.all([loadBoard(), loadMetrics()]);
          } catch (err) {
            setPaymentError(err instanceof Error ? err.message : "Não foi possível confirmar o pagamento.");
            throw err;
          } finally {
            setPaymentSaving(false);
          }
        }}
        onReverseSuccess={async (reason) => {
          if (!token || !detailDeal) return;
          setPaymentSaving(true);
          setPaymentError("");
          try {
            const updated = await api.post<DealDetail>(
              `/sales-funnel/deals/${detailDeal.id}/reverse-success`,
              { reason },
              token,
            );
            setDetailDeal(updated);
            await Promise.all([loadBoard(), loadMetrics()]);
          } catch (err) {
            setPaymentError(err instanceof Error ? err.message : "Não foi possível reverter o sucesso.");
            throw err;
          } finally {
            setPaymentSaving(false);
          }
        }}
      />

      <MarkLostDialog
        open={lostOpen}
        deal={lostDeal}
        saving={lostSaving}
        error={lostError}
        onClose={() => setLostOpen(false)}
        onSubmit={handleMarkLost}
      />
    </div>
    </SalesDealCollapseProvider>
  );
}
