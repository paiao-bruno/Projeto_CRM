"use client";

import Link from "next/link";
import { FormEvent, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Megaphone, Plus } from "lucide-react";
import { useAuth } from "@/components/auth-provider";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { api } from "@/lib/api";
import {
  AD_CHANNELS,
  CAMPAIGN_CHANNEL_LABELS,
  CAMPAIGN_STATUS_LABELS,
} from "@/lib/campaigns";
import { cn } from "@/lib/utils";

type CampaignRow = {
  id: string;
  name: string;
  description?: string | null;
  channel: string;
  status: string;
  archivedAt?: string | null;
  updatedAt: string;
  _count?: { deals: number; recipients: number };
};

type CampaignDetail = CampaignRow & {
  deals: Array<{ id: string; title: string; status: string; stage: { name: string; code: string | null } }>;
};

type Paged<T> = { data: T[]; total: number; page: number; limit: number; totalPages: number };

type SaleOrigin = { id: string; name: string; active: boolean };

type WhatsappOverview = {
  integrationAvailable: boolean;
  reason: string | null;
  period: string;
  lastSyncedAt: string | null;
  messagingLimit: { used: number; cap: number } | null;
  quality: { status: string } | null;
  totals: {
    campaigns: number;
    sent: number;
    delivered: number;
    read: number;
    responded: number;
    failed: number;
    queued: number;
  };
  rates: Record<string, number | null>;
  definitions: Record<string, string>;
  docs: Record<string, string>;
};

const WHATSAPP_PERIODS = [
  ["7d", "Últimos 7 dias"],
  ["30d", "Últimos 30 dias"],
  ["90d", "Últimos 90 dias"],
  ["month", "Este mês"],
] as const;

function formatRate(value: number | null | undefined) {
  if (value === null || value === undefined || Number.isNaN(value)) return "Indisponível";
  return `${Math.round(value * 1000) / 10}%`;
}

function formatMetric(value: number | null | undefined) {
  if (value === null || value === undefined || Number.isNaN(value)) return "Indisponível";
  return String(value);
}

type OriginsManagerProps = {
  visibleOrigins: SaleOrigin[];
  loading: boolean;
  showInactive: boolean;
  onShowInactive: (value: boolean) => void;
  newOrigin: string;
  onNewOriginChange: (value: string) => void;
  originError: string;
  editingOrigin: { id: string; name: string } | null;
  onEditingOrigin: (value: { id: string; name: string } | null) => void;
  savingOrigin: boolean;
  creatingOriginInline: boolean;
  onToggleCreate: () => void;
  onAddOrigin: (name: string) => void;
  onSaveOriginName: (id: string, name: string) => void;
  onToggleActive: (origin: SaleOrigin) => void;
};

function OriginsManager({
  visibleOrigins,
  loading,
  showInactive,
  onShowInactive,
  newOrigin,
  onNewOriginChange,
  originError,
  editingOrigin,
  onEditingOrigin,
  savingOrigin,
  creatingOriginInline,
  onToggleCreate,
  onAddOrigin,
  onSaveOriginName,
  onToggleActive,
}: OriginsManagerProps) {
  return (
    <div id="origins-manager" className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-base font-semibold text-white">Gerenciar origens de venda</h3>
          <p className="text-sm text-slate-400">
            Cadastre de onde vieram os contatos. Origem, meio de entrada e campanha são campos distintos.
          </p>
        </div>
        <label className="flex items-center gap-2 text-sm text-slate-300">
          <input
            type="checkbox"
            checked={showInactive}
            onChange={(event) => onShowInactive(event.target.checked)}
          />
          Mostrar inativos
        </label>
      </div>

      {creatingOriginInline ? (
        <form
          className="flex flex-col gap-2 sm:flex-row sm:items-end"
          onSubmit={(event) => {
            event.preventDefault();
            void onAddOrigin(newOrigin);
          }}
        >
          <div className="flex-1">
            <Label htmlFor="new-origin">Nome</Label>
            <Input
              id="new-origin"
              value={newOrigin}
              onChange={(event) => onNewOriginChange(event.target.value)}
              required
            />
          </div>
          <div className="flex gap-2">
            <Button type="submit" disabled={savingOrigin || !newOrigin.trim()}>
              {savingOrigin ? "Adicionando..." : "Adicionar origem"}
            </Button>
            <Button type="button" variant="secondary" onClick={onToggleCreate}>
              Cancelar
            </Button>
          </div>
        </form>
      ) : (
        <Button type="button" variant="secondary" onClick={onToggleCreate}>
          <Plus size={16} /> Nova origem
        </Button>
      )}
      {originError ? <p className="text-sm text-red-400">{originError}</p> : null}
      {loading ? <p className="text-sm text-slate-400">Carregando origens...</p> : null}
      <div className="space-y-2">
        {visibleOrigins.map((origin) => (
          <div
            key={origin.id}
            className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-800 px-3 py-2"
          >
            {editingOrigin?.id === origin.id ? (
              <form
                className="flex min-w-0 flex-1 flex-wrap gap-2"
                onSubmit={(event) => {
                  event.preventDefault();
                  if (!editingOrigin) return;
                  void onSaveOriginName(origin.id, editingOrigin.name);
                }}
              >
                <Input
                  value={editingOrigin.name}
                  onChange={(event) => onEditingOrigin({ id: origin.id, name: event.target.value })}
                  aria-label="Nome da origem"
                />
                <Button type="submit" variant="secondary" disabled={savingOrigin}>
                  Salvar
                </Button>
                <Button type="button" variant="secondary" onClick={() => onEditingOrigin(null)}>
                  Cancelar
                </Button>
              </form>
            ) : (
              <p className="min-w-0 text-sm text-white">
                {origin.name}
                {!origin.active ? <span className="ml-2 text-xs text-slate-500">Inativa</span> : null}
              </p>
            )}
            <div className="flex gap-2">
              <Button
                type="button"
                variant="secondary"
                onClick={() => onEditingOrigin({ id: origin.id, name: origin.name })}
              >
                Editar
              </Button>
              <Button type="button" variant="secondary" disabled={savingOrigin} onClick={() => onToggleActive(origin)}>
                {origin.active ? "Inativar" : "Reativar"}
              </Button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export default function CampaignsPage() {
  const { token, user } = useAuth();
  const createButtonRef = useRef<HTMLButtonElement>(null);
  const nameInputRef = useRef<HTMLInputElement>(null);
  const listHeadingRef = useRef<HTMLHeadingElement>(null);
  const cancelDeleteRef = useRef<HTMLButtonElement>(null);
  const creatingRef = useRef(false);
  const canManage = Boolean(user?.permissions?.includes("sales_funnel.manage"));

  const [search, setSearch] = useState("");
  const [campaigns, setCampaigns] = useState<CampaignRow[]>([]);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [creating, setCreating] = useState(false);
  const [draft, setDraft] = useState({ name: "", description: "", channel: "LOCAL" });
  const [draftOriginId, setDraftOriginId] = useState("");
  const [savingCampaign, setSavingCampaign] = useState(false);

  const [detail, setDetail] = useState<CampaignDetail | null>(null);

  const [origins, setOrigins] = useState<SaleOrigin[]>([]);
  const [originsLoading, setOriginsLoading] = useState(false);
  const [showInactive, setShowInactive] = useState(false);
  const [managingOrigins, setManagingOrigins] = useState(false);
  const [creatingOriginInline, setCreatingOriginInline] = useState(false);
  const [newOrigin, setNewOrigin] = useState("");
  const [originError, setOriginError] = useState("");
  const [editingOrigin, setEditingOrigin] = useState<{ id: string; name: string } | null>(null);
  const [savingOrigin, setSavingOrigin] = useState(false);

  const [whatsapp, setWhatsapp] = useState<WhatsappOverview | null>(null);
  const [whatsappPeriod, setWhatsappPeriod] = useState("30d");
  const [whatsappLoading, setWhatsappLoading] = useState(false);
  const [whatsappError, setWhatsappError] = useState("");
  const [pendingDelete, setPendingDelete] = useState<CampaignRow | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState("");

  creatingRef.current = creating;

  const activeOrigins = useMemo(() => origins.filter((origin) => origin.active), [origins]);
  const visibleOrigins = useMemo(
    () => (showInactive ? origins : origins.filter((origin) => origin.active)),
    [origins, showInactive],
  );
  const selectedOrigin = origins.find((origin) => origin.id === draftOriginId) ?? null;
  const selectedOriginInactive = Boolean(draftOriginId && selectedOrigin && !selectedOrigin.active);

  const loadCampaigns = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    setError("");
    try {
      const params = new URLSearchParams({ page: String(page), limit: "20", includeArchived: "true" });
      if (search.trim()) params.set("search", search.trim());
      const result = await api.get<Paged<CampaignRow>>(`/campaigns?${params.toString()}`, token);
      setCampaigns(result.data);
      setTotalPages(result.totalPages);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Não foi possível carregar as campanhas.");
    } finally {
      setLoading(false);
    }
  }, [token, page, search]);

  const loadOrigins = useCallback(async () => {
    if (!token) return;
    setOriginsLoading(true);
    setOriginError("");
    try {
      const data = await api.get<SaleOrigin[]>("/sale-origins?includeInactive=true", token);
      setOrigins(data);
    } catch (err) {
      setOriginError(err instanceof Error ? err.message : "Não foi possível carregar origens.");
    } finally {
      setOriginsLoading(false);
    }
  }, [token]);

  const loadWhatsapp = useCallback(async () => {
    if (!token) return;
    setWhatsappLoading(true);
    setWhatsappError("");
    try {
      const data = await api.get<WhatsappOverview>(
        `/campaigns/whatsapp/overview?period=${whatsappPeriod}`,
        token,
      );
      setWhatsapp(data);
    } catch (err) {
      setWhatsappError(err instanceof Error ? err.message : "Não foi possível carregar o painel do WhatsApp.");
    } finally {
      setWhatsappLoading(false);
    }
  }, [token, whatsappPeriod]);

  useEffect(() => {
    void loadCampaigns();
  }, [loadCampaigns]);

  useEffect(() => {
    void loadOrigins();
  }, [loadOrigins]);

  useEffect(() => {
    void loadWhatsapp();
  }, [loadWhatsapp]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    if (!params.has("tab")) return;
    params.delete("tab");
    const query = params.toString();
    window.history.replaceState(null, "", `${window.location.pathname}${query ? `?${query}` : ""}${window.location.hash}`);
  }, []);

  useEffect(() => {
    if (creating) nameInputRef.current?.focus();
  }, [creating]);

  function openCreate() {
    setCreating(true);
    setNotice("");
  }

  function closeCreate() {
    setCreating(false);
    setDraft({ name: "", description: "", channel: "LOCAL" });
    setDraftOriginId("");
    setCreatingOriginInline(false);
    setNewOrigin("");
    queueMicrotask(() => createButtonRef.current?.focus());
  }

  async function createCampaign(event: FormEvent) {
    event.preventDefault();
    if (!token || savingCampaign) return;
    setSavingCampaign(true);
    setError("");
    try {
      await api.post("/campaigns", draft, token);
      setNotice("Campanha salva como rascunho.");
      closeCreate();
      await loadCampaigns();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Não foi possível criar a campanha.");
    } finally {
      setSavingCampaign(false);
    }
  }

  async function archiveCampaign(id: string) {
    if (!token) return;
    try {
      await api.post(`/campaigns/${id}/archive`, {}, token);
      setNotice("Campanha arquivada. Os vínculos do Funil foram preservados.");
      await loadCampaigns();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Não foi possível arquivar.");
    }
  }

  async function openDeleteDialog(campaign: CampaignRow) {
    setDeleteError("");
    setPendingDelete(campaign);
    if (!token) return;
    try {
      const data = await api.get<CampaignDetail>(`/campaigns/${campaign.id}`, token);
      setPendingDelete((current) =>
        current && current.id === data.id
          ? { ...current, name: data.name, _count: data._count }
          : current,
      );
    } catch {
      // Mantém a contagem já carregada no card; o servidor revalida na exclusão.
    }
  }

  function closeDeleteDialog() {
    if (deleting) return;
    setPendingDelete(null);
    setDeleteError("");
  }

  async function confirmDelete() {
    if (!token || !pendingDelete || deleting) return;
    setDeleting(true);
    setDeleteError("");
    try {
      await api.delete(`/campaigns/${pendingDelete.id}`, token);
      const deletedName = pendingDelete.name;
      setPendingDelete(null);
      if (detail?.id === pendingDelete.id) setDetail(null);
      setNotice(`Campanha “${deletedName}” excluída permanentemente.`);
      await loadCampaigns();
      queueMicrotask(() => listHeadingRef.current?.focus());
    } catch (err) {
      setDeleteError(err instanceof Error ? err.message : "Não foi possível excluir a campanha.");
    } finally {
      setDeleting(false);
    }
  }

  async function openDetail(id: string) {
    if (!token) return;
    try {
      const data = await api.get<CampaignDetail>(`/campaigns/${id}`, token);
      setDetail(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Não foi possível abrir a campanha.");
    }
  }

  async function saveCampaignName(campaign: CampaignRow, name: string) {
    if (!token) return;
    try {
      await api.patch(`/campaigns/${campaign.id}`, { name }, token);
      setNotice("Nome atualizado.");
      await loadCampaigns();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Não foi possível editar.");
    }
  }

  async function addOrigin(name: string, opts: { selectIfCreating?: boolean; replaceDraftSelection?: boolean } = {}) {
    if (!token || savingOrigin) return;
    setSavingOrigin(true);
    setOriginError("");
    try {
      const created = await api.post<SaleOrigin>("/sale-origins", { name }, token);
      setNewOrigin("");
      setCreatingOriginInline(false);
      setNotice("Origem cadastrada.");
      await loadOrigins();
      if (opts.selectIfCreating && creatingRef.current && created?.id) {
        const canReplace = opts.replaceDraftSelection || !draftOriginId;
        if (canReplace) setDraftOriginId(created.id);
      }
    } catch (err) {
      setOriginError(err instanceof Error ? err.message : "Não foi possível cadastrar a origem.");
    } finally {
      setSavingOrigin(false);
    }
  }

  async function saveOriginName(id: string, name: string) {
    if (!token || savingOrigin) return;
    setSavingOrigin(true);
    setOriginError("");
    try {
      await api.patch(`/sale-origins/${id}`, { name }, token);
      setEditingOrigin(null);
      setNotice("Origem atualizada.");
      await loadOrigins();
    } catch (err) {
      setOriginError(err instanceof Error ? err.message : "Erro ao salvar.");
    } finally {
      setSavingOrigin(false);
    }
  }

  async function toggleOriginActive(origin: SaleOrigin) {
    if (!token || savingOrigin) return;
    setSavingOrigin(true);
    setOriginError("");
    try {
      await api.post(`/sale-origins/${origin.id}/${origin.active ? "deactivate" : "activate"}`, {}, token);
      await loadOrigins();
      if (origin.active && draftOriginId === origin.id) {
        setOriginError("A origem selecionada foi inativada. Escolha uma origem ativa ou limpe a seleção.");
      }
    } catch (err) {
      setOriginError(err instanceof Error ? err.message : "Erro ao atualizar.");
    } finally {
      setSavingOrigin(false);
    }
  }

  const originsManager = (
    <OriginsManager
      visibleOrigins={visibleOrigins}
      loading={originsLoading}
      showInactive={showInactive}
      onShowInactive={setShowInactive}
      newOrigin={newOrigin}
      onNewOriginChange={setNewOrigin}
      originError={originError}
      editingOrigin={editingOrigin}
      onEditingOrigin={setEditingOrigin}
      savingOrigin={savingOrigin}
      creatingOriginInline={creatingOriginInline}
      onToggleCreate={() => {
        setCreatingOriginInline((open) => !open);
        setOriginError("");
      }}
      onAddOrigin={(name) => void addOrigin(name, { selectIfCreating: true, replaceDraftSelection: true })}
      onSaveOriginName={(id, name) => void saveOriginName(id, name)}
      onToggleActive={(origin) => void toggleOriginActive(origin)}
    />
  );

  return (
    <div className="space-y-10">
      <div>
        <p className="text-xs vx-muted">Início / Campanhas</p>
        <h1 className="mt-1 text-3xl font-semibold text-white">Campanhas</h1>
        <p className="mt-1 text-slate-400">
          Cadastro comercial da organização. Associar uma campanha a uma oportunidade classifica o Funil; não envia mensagens nem altera consentimento.
        </p>
      </div>

      {notice ? <p className="text-sm text-emerald-300">{notice}</p> : null}
      {error ? (
        <div className="rounded-xl border border-red-900/60 bg-red-950/40 p-3 text-sm text-red-200">
          <p>{error}</p>
          <Button className="mt-2" variant="secondary" onClick={() => void loadCampaigns()}>
            Tentar novamente
          </Button>
        </div>
      ) : null}

      <section className="space-y-4" aria-labelledby="gestao-campanhas-heading">
        <h2
          id="gestao-campanhas-heading"
          ref={listHeadingRef}
          tabIndex={-1}
          className="text-xl font-semibold text-white outline-none"
        >
          Gestão de Campanhas
        </h2>

        <div className="flex flex-col gap-3 lg:flex-row lg:items-end">
          <div className="min-w-0 flex-1">
            <Label htmlFor="campaign-search">Localizar campanhas</Label>
            <Input
              id="campaign-search"
              value={search}
              onChange={(event) => {
                setPage(1);
                setSearch(event.target.value);
              }}
              placeholder="Nome da campanha"
            />
          </div>
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              variant="secondary"
              aria-expanded={managingOrigins}
              aria-controls="origins-manager"
              onClick={() => setManagingOrigins((open) => !open)}
            >
              Gerenciar origens
            </Button>
            <Link
              className="inline-flex h-11 items-center rounded-xl px-4 text-sm font-semibold vx-readable-on-navy"
              href="/inbox"
            >
              Chat
            </Link>
            <Button
              ref={createButtonRef}
              type="button"
              aria-expanded={creating}
              aria-controls="nova-campanha-card"
              onClick={openCreate}
            >
              <Plus size={16} /> Nova campanha
            </Button>
          </div>
        </div>

        {creating ? (
          <Card id="nova-campanha-card">
            <CardHeader>
              <CardTitle>Nova campanha</CardTitle>
              <p className="text-sm text-slate-400">Configure as informações gerais da campanha e sua origem comercial.</p>
            </CardHeader>
            <CardContent className="space-y-6">
              <form className="space-y-4" onSubmit={createCampaign}>
                <fieldset className="space-y-3">
                  <legend className="text-sm font-semibold text-white">Informações gerais</legend>
                  <div>
                    <Label htmlFor="campaign-name">Nome</Label>
                    <Input
                      ref={nameInputRef}
                      id="campaign-name"
                      required
                      value={draft.name}
                      onChange={(event) => setDraft({ ...draft, name: event.target.value })}
                    />
                  </div>
                  <div>
                    <Label htmlFor="campaign-origin">Origem de Vendas</Label>
                    <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                      <select
                        id="campaign-origin"
                        className="h-11 min-w-0 w-full rounded-xl border border-slate-700 bg-slate-950/60 px-3 text-sm vx-readable-on-navy"
                        value={selectedOriginInactive ? "" : draftOriginId}
                        onChange={(event) => setDraftOriginId(event.target.value)}
                      >
                        <option value="">Sem origem (opcional)</option>
                        {activeOrigins.map((origin) => (
                          <option key={origin.id} value={origin.id}>
                            {origin.name}
                          </option>
                        ))}
                      </select>
                      <Button
                        type="button"
                        variant="secondary"
                        aria-expanded={creatingOriginInline}
                        aria-controls="origins-manager"
                        onClick={() => {
                          setManagingOrigins(true);
                          setCreatingOriginInline(true);
                        }}
                      >
                        <Plus size={16} /> Nova origem
                      </Button>
                    </div>
                    <p className="mt-2 text-xs text-slate-500">
                      Seleção de contexto: esta origem não será vinculada à campanha ao salvar.
                    </p>
                    {selectedOriginInactive ? (
                      <p className="mt-2 text-sm text-amber-300">
                        A origem selecionada está inativa. Escolha uma origem ativa ou limpe a seleção. Vínculos
                        históricos do Funil não são alterados.
                      </p>
                    ) : null}
                  </div>
                  <div>
                    <Label htmlFor="campaign-description">Descrição</Label>
                    <Textarea
                      id="campaign-description"
                      value={draft.description}
                      onChange={(event) => setDraft({ ...draft, description: event.target.value })}
                    />
                  </div>
                  <p className="text-xs text-slate-500">
                    Não é necessário número WhatsApp, modelo aprovado ou credencial Meta para cadastrar. O cadastro
                    comercial não configura integração nem inicia envio.
                  </p>
                </fieldset>

                <div className="flex justify-end gap-2">
                  <Button type="button" variant="secondary" onClick={closeCreate} disabled={savingCampaign}>
                    Cancelar
                  </Button>
                  <Button type="submit" disabled={savingCampaign}>
                    {savingCampaign ? "Salvando..." : "Salvar rascunho"}
                  </Button>
                </div>
              </form>

              {managingOrigins ? <div className="rounded-2xl border border-slate-800 p-4">{originsManager}</div> : null}
            </CardContent>
          </Card>
        ) : null}

        {!creating && managingOrigins ? (
          <Card>
            <CardContent className="pt-6">{originsManager}</CardContent>
          </Card>
        ) : null}

        {loading ? <p className="text-sm text-slate-400">Carregando campanhas...</p> : null}
        {!loading && campaigns.length === 0 ? (
          <Card>
            <CardContent className="flex min-h-48 flex-col items-center justify-center text-center">
              <Megaphone className="mb-2 text-slate-500" />
              <p className="font-semibold text-white">Nenhuma campanha ainda</p>
              <p className="text-sm text-slate-400">Crie um rascunho local para associá-lo às oportunidades do Funil.</p>
            </CardContent>
          </Card>
        ) : (
          <div className="space-y-2">
            {campaigns.map((campaign) => (
              <article key={campaign.id} className="rounded-2xl border border-slate-800 p-4">
                <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
                  <div className="min-w-0">
                    <h3 className="truncate font-semibold text-white">{campaign.name}</h3>
                    <p className="text-xs text-slate-400">
                      {CAMPAIGN_CHANNEL_LABELS[campaign.channel as keyof typeof CAMPAIGN_CHANNEL_LABELS] ?? campaign.channel}
                      {" · "}
                      {CAMPAIGN_STATUS_LABELS[campaign.status as keyof typeof CAMPAIGN_STATUS_LABELS] ?? campaign.status}
                      {campaign.archivedAt ? " · Arquivada" : ""}
                      {" · "}
                      {campaign._count?.deals ?? 0} oportunidades vinculadas
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <Button type="button" variant="secondary" onClick={() => void openDetail(campaign.id)}>
                      Detalhes
                    </Button>
                    {!campaign.archivedAt ? (
                      <Button type="button" variant="secondary" onClick={() => void archiveCampaign(campaign.id)}>
                        Arquivar
                      </Button>
                    ) : null}
                    {canManage ? (
                      <Button type="button" variant="danger" onClick={() => void openDeleteDialog(campaign)}>
                        Deletar
                      </Button>
                    ) : null}
                  </div>
                </div>
                <form
                  className="mt-3 flex min-w-0 flex-col gap-2 sm:flex-row"
                  onSubmit={(event) => {
                    event.preventDefault();
                    const form = new FormData(event.currentTarget);
                    void saveCampaignName(campaign, String(form.get("name") ?? campaign.name));
                  }}
                >
                  <Input name="name" defaultValue={campaign.name} aria-label={`Renomear ${campaign.name}`} />
                  <Button type="submit" variant="secondary">
                    Salvar nome
                  </Button>
                </form>
              </article>
            ))}
          </div>
        )}

        {totalPages > 1 ? (
          <div className="flex gap-2">
            <Button type="button" variant="secondary" disabled={page <= 1} onClick={() => setPage((value) => value - 1)}>
              Anterior
            </Button>
            <Button
              type="button"
              variant="secondary"
              disabled={page >= totalPages}
              onClick={() => setPage((value) => value + 1)}
            >
              Próxima
            </Button>
          </div>
        ) : null}

        {detail ? (
          <Card>
            <CardHeader>
              <CardTitle>{detail.name}</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              <p className="text-sm text-slate-400">{detail.description || "Sem descrição."}</p>
              <p className="text-sm">
                Canal: {detail.channel} · Status:{" "}
                {CAMPAIGN_STATUS_LABELS[detail.status as keyof typeof CAMPAIGN_STATUS_LABELS] ?? detail.status}
              </p>
              <h3 className="text-sm font-semibold text-white">Oportunidades vinculadas</h3>
              {detail.deals.length === 0 ? (
                <p className="text-sm text-slate-500">Nenhuma oportunidade associada.</p>
              ) : (
                <ul className="space-y-1 text-sm text-slate-300">
                  {detail.deals.map((deal) => (
                    <li key={deal.id}>
                      {deal.title} · {deal.stage.name}
                    </li>
                  ))}
                </ul>
              )}
              <Button type="button" variant="secondary" onClick={() => setDetail(null)}>
                Fechar
              </Button>
            </CardContent>
          </Card>
        ) : null}
      </section>

      <section className="space-y-4" aria-labelledby="whatsapp-monitor-heading">
        <h2 id="whatsapp-monitor-heading" className="text-xl font-semibold text-white">
          Monitoramento de Campanhas do WhatsApp
        </h2>

        <div className="flex flex-wrap gap-2" aria-label="Período do relatório">
          {WHATSAPP_PERIODS.map(([value, label]) => (
            <button
              key={value}
              type="button"
              className={cn(
                "rounded-xl px-3 py-2 text-sm",
                whatsappPeriod === value ? "bg-amber-400/20 vx-readable-on-navy" : "text-slate-400",
              )}
              onClick={() => setWhatsappPeriod(value)}
            >
              {label}
            </button>
          ))}
        </div>

        {whatsappLoading ? <p className="text-sm text-slate-400">Carregando visão geral...</p> : null}
        {whatsappError ? (
          <p className="rounded-xl border border-red-900/60 bg-red-950/40 p-3 text-sm text-red-200">{whatsappError}</p>
        ) : null}
        {whatsapp ? (
          <div className="space-y-4">
            {!whatsapp.integrationAvailable ? (
              <p className="rounded-xl border border-amber-900/50 bg-amber-950/20 p-3 text-sm vx-readable-on-navy">
                {whatsapp.reason} Envio permanece bloqueado até a integração em Integrações.
              </p>
            ) : null}
            <p className="text-xs text-slate-500">
              Última sincronização:{" "}
              {whatsapp.lastSyncedAt
                ? new Date(whatsapp.lastSyncedAt).toLocaleString("pt-BR")
                : "Indisponível (sem integração ativa)"}
            </p>
            <Card>
              <CardHeader>
                <CardTitle>Utilização do limite de mensagens</CardTitle>
              </CardHeader>
              <CardContent>
                {whatsapp.messagingLimit ? (
                  <div>
                    <div className="mb-1 flex justify-between text-xs text-slate-400">
                      <span>
                        {whatsapp.messagingLimit.used} / {whatsapp.messagingLimit.cap}
                      </span>
                    </div>
                    <div className="h-2 rounded-full bg-slate-800">
                      <div
                        className="h-2 rounded-full bg-amber-400"
                        style={{
                          width: `${Math.min(100, (whatsapp.messagingLimit.used / Math.max(whatsapp.messagingLimit.cap, 1)) * 100)}%`,
                        }}
                      />
                    </div>
                  </div>
                ) : (
                  <p className="text-sm text-slate-400">Indisponível sem conta WhatsApp conectada. Não é zero.</p>
                )}
                <a
                  className="mt-2 inline-block text-sm text-amber-300"
                  href={whatsapp.docs.limits}
                  target="_blank"
                  rel="noreferrer"
                >
                  O que são os limites?
                </a>
              </CardContent>
            </Card>
            <Card>
              <CardHeader>
                <CardTitle>Qualidade dos números conectados</CardTitle>
              </CardHeader>
              <CardContent>
                {whatsapp.quality ? (
                  <p>{whatsapp.quality.status}</p>
                ) : (
                  <p className="text-sm text-slate-400">Situação de qualidade indisponível até conectar um número.</p>
                )}
              </CardContent>
            </Card>
            <div className="grid gap-3 md:grid-cols-4 xl:grid-cols-7">
              {(
                [
                  ["Campanhas", whatsapp.totals.campaigns],
                  ["Enviadas", whatsapp.totals.sent],
                  ["Entregues", whatsapp.totals.delivered],
                  ["Lidas", whatsapp.totals.read],
                  ["Responderam", whatsapp.totals.responded],
                  ["Falhas", whatsapp.totals.failed],
                  ["Na fila", whatsapp.totals.queued],
                ] as const
              ).map(([label, value]) => (
                <Card key={label}>
                  <CardContent className="pt-5">
                    <p className="text-xs text-slate-500">{label}</p>
                    <p className="text-2xl font-semibold text-white">{formatMetric(value)}</p>
                  </CardContent>
                </Card>
              ))}
            </div>
            <p className="text-xs text-slate-500">
              Entregues: {formatRate(whatsapp.rates.delivered)} · Lidas: {formatRate(whatsapp.rates.read)} · Responderam:{" "}
              {formatRate(whatsapp.rates.responded)} · Falhas: {formatRate(whatsapp.rates.failed)}
            </p>
            <p className="text-xs text-slate-500">{whatsapp.definitions.responded}</p>
          </div>
        ) : null}
      </section>

      <section className="space-y-4" aria-labelledby="canais-heading">
        <div>
          <h2 id="canais-heading" className="text-xl font-semibold text-white">
            Canais de Divulgação
          </h2>
          <p className="mt-1 text-sm text-slate-400">
            Referência dos formatos de mídia. Cadastrar como origem usa o catálogo comercial da organização; não ativa
            anúncios.
          </p>
        </div>
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {AD_CHANNELS.map((channel) => (
            <Card key={channel.id}>
              <CardHeader>
                <CardTitle>{channel.name}</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                <p className="text-sm text-slate-400">{channel.summary}</p>
                <a className="text-sm font-semibold text-amber-300" href={channel.href} target="_blank" rel="noreferrer">
                  Documentação oficial
                </a>
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => void addOrigin(channel.originName, { selectIfCreating: true, replaceDraftSelection: false })}
                  disabled={savingOrigin}
                >
                  Cadastrar como origem
                </Button>
              </CardContent>
            </Card>
          ))}
        </div>
      </section>

      <Dialog
        open={Boolean(pendingDelete)}
        onOpenChange={(open) => {
          if (!open) closeDeleteDialog();
        }}
      >
        <DialogContent
          className="max-w-lg"
          role="alertdialog"
          disableDismiss={deleting}
          onOpenAutoFocus={(event) => {
            event.preventDefault();
            cancelDeleteRef.current?.focus();
          }}
        >
          <DialogHeader>
            <DialogTitle>Excluir campanha permanentemente?</DialogTitle>
            <DialogDescription>
              {pendingDelete
                ? `Tem certeza de que deseja excluir a campanha “${pendingDelete.name}”? Esta ação é permanente e não poderá ser desfeita.`
                : null}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 p-6">
            {(pendingDelete?._count?.deals ?? 0) > 0 ? (
              <p className="text-sm text-slate-300">
                {pendingDelete?._count?.deals} oportunidade(s) vinculadas. As oportunidades serão preservadas e
                ficarão sem campanha. Suas origens de venda não serão alteradas.
              </p>
            ) : null}
            {deleteError ? (
              <p className="text-sm text-red-400" role="alert">
                {deleteError}
              </p>
            ) : null}
            <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <Button
                ref={cancelDeleteRef}
                type="button"
                variant="secondary"
                disabled={deleting}
                onClick={closeDeleteDialog}
              >
                Não, cancelar
              </Button>
              <Button type="button" variant="danger" disabled={deleting} aria-busy={deleting} onClick={() => void confirmDelete()}>
                {deleting ? "Excluindo..." : "Sim, excluir permanentemente"}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
