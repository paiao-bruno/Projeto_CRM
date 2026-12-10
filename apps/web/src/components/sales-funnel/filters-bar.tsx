"use client";

import { RefreshCcw, Search, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { DealPriority, SalesFunnelFilters, TenantMemberSummary } from "@/lib/types";
import { priorityLabels } from "@/lib/sales-funnel-utils";
import { SALES_FUNNEL_STAGES } from "@/lib/sales-funnel.constants";
import { cn } from "@/lib/utils";

type FiltersBarProps = {
  filters: SalesFunnelFilters;
  members: TenantMemberSummary[];
  onChange: (filters: SalesFunnelFilters) => void;
  onRefresh: () => void;
  loading?: boolean;
  /** Régua: só perdidas/arquivadas, como no quadro de cobrança. */
  compact?: boolean;
  /** Quadro do Funil: uma linha densa. Indicadores e demais telas usam o layout padrão. */
  boardDensity?: boolean;
};

export function FiltersBar({
  filters,
  members,
  onChange,
  onRefresh,
  loading = false,
  compact = false,
  boardDensity = false,
}: FiltersBarProps) {
  function update<K extends keyof SalesFunnelFilters>(key: K, value: SalesFunnelFilters[K]) {
    onChange({ ...filters, [key]: value });
  }

  function clearFilters() {
    onChange({});
  }

  const hasFilters = Object.values(filters).some(
    (value) => value !== undefined && value !== "" && value !== false,
  );

  if (compact) {
    return (
      <div className="flex flex-wrap gap-4 text-sm text-slate-400">
        <label className="flex items-center gap-2">
          <input
            type="checkbox"
            checked={Boolean(filters.includeLost)}
            onChange={(event) => update("includeLost", event.target.checked || undefined)}
          />
          Incluir perdidas
        </label>
        <label className="flex items-center gap-2">
          <input
            type="checkbox"
            checked={Boolean(filters.includeArchived)}
            onChange={(event) => update("includeArchived", event.target.checked || undefined)}
          />
          Incluir arquivadas
        </label>
      </div>
    );
  }

  const dense = boardDensity;
  const fieldHeight = dense ? "h-9" : "h-11";
  const labelClass = dense ? "text-xs text-slate-400" : undefined;
  const selectClass = cn(
    "w-full rounded-xl border border-slate-700 bg-slate-950/60 px-3 text-sm vx-readable-on-navy",
    fieldHeight,
  );

  const searchField = (
    <div className={dense ? "min-w-[180px]" : "min-w-[220px] flex-1"}>
      <Label htmlFor="search" className={labelClass}>Pesquisar</Label>
      <div className="relative">
        <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" size={16} />
        <Input
          id="search"
          className={cn("pl-9", fieldHeight)}
          placeholder="Nome, telefone, e-mail, cidade..."
          value={filters.search ?? ""}
          onChange={(event) => update("search", event.target.value)}
        />
      </div>
    </div>
  );

  const stageField = (
    <div className={dense ? "min-w-0" : undefined}>
      <Label htmlFor="stageCode" className={labelClass}>Etapa</Label>
      <select
        id="stageCode"
        className={cn(selectClass, !dense && "min-w-40")}
        value={filters.stageCode ?? ""}
        onChange={(event) => update("stageCode", event.target.value || undefined)}
      >
        <option value="">Todas</option>
        {SALES_FUNNEL_STAGES.map((stage) => (
          <option key={stage.code} value={stage.code}>
            {stage.name}
          </option>
        ))}
      </select>
    </div>
  );

  const ownerField = (
    <div className={dense ? "min-w-0" : undefined}>
      <Label htmlFor="ownerMemberId" className={labelClass}>Responsável</Label>
      <select
        id="ownerMemberId"
        className={cn(selectClass, !dense && "min-w-44")}
        value={filters.ownerMemberId ?? ""}
        onChange={(event) => update("ownerMemberId", event.target.value || undefined)}
      >
        <option value="">Todos</option>
        {members.map((member) => (
          <option key={member.id} value={member.id}>
            {member.displayName ?? member.user.name}
          </option>
        ))}
      </select>
    </div>
  );

  const priorityField = (
    <div className={dense ? "min-w-0" : undefined}>
      <Label htmlFor="priority" className={labelClass}>Prioridade</Label>
      <select
        id="priority"
        className={cn(selectClass, !dense && "min-w-36")}
        value={filters.priority ?? ""}
        onChange={(event) =>
          update("priority", (event.target.value || undefined) as DealPriority | undefined)
        }
      >
        <option value="">Todas</option>
        {Object.entries(priorityLabels).map(([value, label]) => (
          <option key={value} value={value}>
            {label}
          </option>
        ))}
      </select>
    </div>
  );

  const fromField = (
    <div className={dense ? "min-w-0" : undefined}>
      <Label htmlFor="createdFrom" className={labelClass}>Período inicial</Label>
      <Input
        id="createdFrom"
        type="date"
        className={fieldHeight}
        value={filters.createdFrom?.slice(0, 10) ?? ""}
        onChange={(event) =>
          update("createdFrom", event.target.value ? `${event.target.value}T00:00:00.000Z` : undefined)
        }
      />
    </div>
  );

  const toField = (
    <div className={dense ? "min-w-0" : undefined}>
      <Label htmlFor="createdTo" className={labelClass}>Período final</Label>
      <Input
        id="createdTo"
        type="date"
        className={fieldHeight}
        value={filters.createdTo?.slice(0, 10) ?? ""}
        onChange={(event) =>
          update("createdTo", event.target.value ? `${event.target.value}T23:59:59.999Z` : undefined)
        }
      />
    </div>
  );

  const refreshButton = (
    <Button
      type="button"
      variant="secondary"
      onClick={onRefresh}
      disabled={loading}
      className={
        dense
          ? "h-9 shrink-0 border-[var(--vx-primary)] bg-transparent px-3 text-[var(--vx-primary)] hover:bg-[var(--vx-primary)]/10"
          : undefined
      }
    >
      <RefreshCcw size={16} />
      Atualizar
    </Button>
  );

  return (
    <div className={cn("rounded-2xl border border-slate-800 bg-slate-950/50", dense ? "space-y-2 px-3 py-2.5" : "space-y-4 p-4 rounded-3xl")}>
      <div
        className={cn(
          dense
            ? "grid grid-cols-1 items-end gap-2.5 sm:grid-cols-2 min-[1480px]:grid-cols-[minmax(200px,1.7fr)_minmax(110px,0.9fr)_minmax(120px,1fr)_minmax(100px,0.85fr)_minmax(140px,1fr)_minmax(140px,1fr)_auto]"
            : "flex flex-wrap items-end gap-3",
        )}
      >
        {searchField}
        {stageField}
        {ownerField}
        {priorityField}
        {fromField}
        {toField}
        <div className={cn("flex", dense ? "items-end" : "gap-2")}>{refreshButton}</div>
      </div>

      <div className={cn("flex flex-wrap items-center text-slate-400", dense ? "gap-x-5 gap-y-1 text-xs" : "gap-4 text-sm")}>
        <label className="flex items-center gap-2">
          <input
            type="checkbox"
            checked={Boolean(filters.includeLost)}
            onChange={(event) => update("includeLost", event.target.checked || undefined)}
          />
          Incluir perdidas
        </label>
        <label className="flex items-center gap-2">
          <input
            type="checkbox"
            checked={Boolean(filters.includeArchived)}
            onChange={(event) => update("includeArchived", event.target.checked || undefined)}
          />
          Incluir arquivadas
        </label>
        {hasFilters ? (
          <Button type="button" variant="ghost" onClick={clearFilters} className={dense ? "h-8 px-2" : undefined}>
            <X size={16} />
            Limpar filtros
          </Button>
        ) : null}
      </div>
    </div>
  );
}
