"use client";

import { FormEvent, useEffect, useRef, useState } from "react";
import { AlertTriangle, Trash2 } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { DealDetail, DealPriority, DealSummary, TenantMemberSummary } from "@/lib/types";
import { SALES_FUNNEL_STAGE_CODES, SALES_FUNNEL_STAGES } from "@/lib/sales-funnel.constants";
import { ownerLabel, priorityLabels } from "@/lib/sales-funnel-utils";
import { CampaignSelect } from "@/components/campaigns/campaign-select";
import { SaleOriginSelect } from "@/components/campaigns/sale-origin-select";
import { useAuth } from "@/components/auth-provider";
import { CAMPAIGN_STATUS_LABELS } from "@/lib/campaigns";
import { BILLING_COLLECTION_STAGES } from "@/lib/billing-collection.constants";
import {
  commercialAttributionPayload,
  funnelBoardCopy,
  showsCommercialAttribution,
  type FunnelBoardKind,
} from "@/lib/funnel-board-kind";
import { useResolvedFunnelBoardKind } from "@/lib/use-funnel-board-kind";
import {
  DEAL_CLIENT_TYPES,
  DEAL_CONTACT_TYPES,
  isAllowedClientType,
  isAllowedContactType,
} from "@/lib/deal-classification";

export type DealFormValues = {
  title: string;
  phone: string;
  email: string;
  clientType: string;
  entrySource: string;
  contactType: string;
  city: string;
  neighborhood: string;
  priority: DealPriority;
  valueCents: string;
  ownerMemberId: string;
  nextAction: string;
  nextActionAt: string;
  notes: string;
  stageCode: string;
  campaignId: string;
  saleOriginId: string;
};

export const emptyDealForm = (stageCode?: string, kind: FunnelBoardKind = "sales"): DealFormValues => ({
  title: "",
  phone: "",
  email: "",
  clientType: "",
  entrySource: "",
  contactType: "",
  city: "",
  neighborhood: "",
  priority: "MEDIUM",
  valueCents: "",
  ownerMemberId: "",
  nextAction: "",
  nextActionAt: "",
  notes: "",
  stageCode: stageCode ?? (kind === "billing" ? BILLING_COLLECTION_STAGES[0].code : SALES_FUNNEL_STAGES[0].code),
  campaignId: "",
  saleOriginId: "",
});

function toFormValues(deal: DealSummary): DealFormValues {
  return {
    title: deal.title,
    phone: deal.phone ?? "",
    email: deal.email ?? "",
    clientType: deal.clientType ?? "",
    entrySource: deal.entrySource ?? "",
    contactType: deal.contactType ?? "",
    city: deal.city ?? "",
    neighborhood: deal.neighborhood ?? "",
    priority: deal.priority,
    valueCents: deal.valueCents > 0 ? String(deal.valueCents / 100) : "",
    ownerMemberId: deal.ownerMember?.id ?? "",
    nextAction: deal.nextAction ?? "",
    nextActionAt: deal.nextActionAt ? deal.nextActionAt.slice(0, 16) : "",
    notes: deal.notes ?? "",
    stageCode: deal.stage.code ?? SALES_FUNNEL_STAGES[0].code,
    campaignId: deal.campaignId ?? deal.campaign?.id ?? "",
    saleOriginId: deal.saleOriginId ?? deal.saleOrigin?.id ?? "",
  };
}

function classificationField(current: string, original: string | null | undefined) {
  const previous = original ?? "";
  if (current === previous) return undefined;
  return current || null;
}

function toPayload(
  form: DealFormValues,
  kind: FunnelBoardKind = "sales",
  original?: DealSummary | null,
) {
  const payload: Record<string, unknown> = {
    title: form.title,
    phone: form.phone || undefined,
    email: form.email || undefined,
    entrySource: form.entrySource || undefined,
    city: form.city || undefined,
    neighborhood: form.neighborhood || undefined,
    priority: form.priority,
    ownerMemberId: form.ownerMemberId || undefined,
    nextAction: form.nextAction || undefined,
    nextActionAt: form.nextActionAt ? new Date(form.nextActionAt).toISOString() : undefined,
    notes: form.notes || undefined,
    stageCode: form.stageCode,
    ...(kind === "billing" ? { board: "billing" as const } : {}),
    ...commercialAttributionPayload(kind, form.campaignId, form.saleOriginId),
  };
  if (original) {
    const clientType = classificationField(form.clientType, original.clientType);
    const contactType = classificationField(form.contactType, original.contactType);
    if (clientType !== undefined) payload.clientType = clientType;
    if (contactType !== undefined) payload.contactType = contactType;
  } else {
    if (form.clientType) payload.clientType = form.clientType;
    if (form.contactType) payload.contactType = form.contactType;
  }
  if (kind === "billing") {
    payload.valueCents = form.valueCents
      ? Math.round(Number(form.valueCents.replace(",", ".")) * 100)
      : 0;
  }
  return payload;
}

type DealFormDialogProps = {
  open: boolean;
  mode: "create" | "edit";
  kind?: FunnelBoardKind;
  initialDeal?: DealSummary | null;
  members: TenantMemberSummary[];
  defaultStageCode?: string;
  saving?: boolean;
  error?: string;
  onClose: () => void;
  onSubmit: (payload: Record<string, unknown>, version?: number) => Promise<void>;
};

export function DealFormDialog({
  open,
  mode,
  kind,
  initialDeal,
  members,
  defaultStageCode,
  saving = false,
  error = "",
  onClose,
  onSubmit,
}: DealFormDialogProps) {
  const { token } = useAuth();
  const resolvedKind = useResolvedFunnelBoardKind(kind);
  const copy = funnelBoardCopy(resolvedKind);
  const commercialFields = showsCommercialAttribution(resolvedKind);
  const stageOptions =
    resolvedKind === "billing"
      ? BILLING_COLLECTION_STAGES
      : SALES_FUNNEL_STAGES.filter((stage) => stage.code !== SALES_FUNNEL_STAGE_CODES.SUCESSO);
  const [form, setForm] = useState<DealFormValues>(
    emptyDealForm(defaultStageCode ?? initialDeal?.stage.code ?? undefined, resolvedKind),
  );

  useEffect(() => {
    if (!open) return;
    setForm(
      initialDeal ? toFormValues(initialDeal) : emptyDealForm(defaultStageCode, resolvedKind),
    );
  }, [open, initialDeal, defaultStageCode, resolvedKind]);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    await onSubmit(toPayload(form, resolvedKind, initialDeal), initialDeal?.version);
  }

  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogContent className="max-w-3xl">
        <DialogHeader>
          <DialogTitle>
            {mode === "create" ? copy.createTitle : copy.editTitle}
          </DialogTitle>
          <DialogDescription>
            {copy.formDescription}
          </DialogDescription>
        </DialogHeader>

        <form className="space-y-4 p-6 pt-0" onSubmit={handleSubmit}>
          <div className="grid gap-4 md:grid-cols-2">
            <div className="md:col-span-2">
              <Label htmlFor="title">{copy.nameLabel}</Label>
              <Input
                id="title"
                required
                aria-label={copy.nameLabel}
                value={form.title}
                onChange={(event) => setForm({ ...form, title: event.target.value })}
              />
            </div>
            <div>
              <Label htmlFor="phone">Telefone</Label>
              <Input
                id="phone"
                value={form.phone}
                onChange={(event) => setForm({ ...form, phone: event.target.value })}
              />
            </div>
            <div>
              <Label htmlFor="email">E-mail</Label>
              <Input
                id="email"
                type="email"
                value={form.email}
                onChange={(event) => setForm({ ...form, email: event.target.value })}
              />
            </div>
            <div>
              <Label htmlFor="clientType">Tipo de cliente</Label>
              <select
                id="clientType"
                className="h-11 w-full rounded-xl border border-slate-700 bg-slate-950/60 px-3 text-sm vx-readable-on-navy"
                value={form.clientType}
                onChange={(event) => setForm({ ...form, clientType: event.target.value })}
                aria-label="Tipo de cliente"
              >
                <option value="">Selecione...</option>
                {initialDeal?.clientType && !isAllowedClientType(initialDeal.clientType) ? (
                  <option value={initialDeal.clientType}>
                    {initialDeal.clientType} (histórico)
                  </option>
                ) : null}
                {DEAL_CLIENT_TYPES.map((option) => (
                  <option key={option} value={option}>
                    {option}
                  </option>
                ))}
              </select>
              {initialDeal?.clientType && !isAllowedClientType(initialDeal.clientType) ? (
                <p className="mt-1 text-xs text-slate-500">
                  Valor histórico preservado até você escolher Pessoa Jurídica ou Pessoa Física.
                </p>
              ) : null}
            </div>
            <div>
              <Label htmlFor="entrySource">Meio de entrada</Label>
              <Input
                id="entrySource"
                value={form.entrySource}
                onChange={(event) => setForm({ ...form, entrySource: event.target.value })}
              />
            </div>
            {commercialFields ? (
              <div>
                <Label htmlFor="campaignId">Campanha</Label>
                <CampaignSelect
                  token={token}
                  id="campaignId"
                  value={form.campaignId}
                  selected={initialDeal?.campaign ?? null}
                  onChange={(campaignId) => setForm({ ...form, campaignId })}
                />
              </div>
            ) : null}
            {commercialFields ? (
              <div>
                <Label htmlFor="saleOriginId">Origem de venda</Label>
                <SaleOriginSelect
                  token={token}
                  id="saleOriginId"
                  value={form.saleOriginId}
                  selected={initialDeal?.saleOrigin ?? null}
                  onChange={(saleOriginId, origin) =>
                    setForm({
                      ...form,
                      saleOriginId,
                      entrySource: origin ? origin.name : form.entrySource,
                    })
                  }
                />
              </div>
            ) : null}
            <div>
              <Label htmlFor="contactType">Tipo de contato</Label>
              <select
                id="contactType"
                className="h-11 w-full rounded-xl border border-slate-700 bg-slate-950/60 px-3 text-sm vx-readable-on-navy"
                value={form.contactType}
                onChange={(event) => setForm({ ...form, contactType: event.target.value })}
                aria-label="Tipo de contato"
              >
                <option value="">Selecione...</option>
                {initialDeal?.contactType && !isAllowedContactType(initialDeal.contactType) ? (
                  <option value={initialDeal.contactType}>
                    {initialDeal.contactType} (histórico)
                  </option>
                ) : null}
                {DEAL_CONTACT_TYPES.map((option) => (
                  <option key={option} value={option}>
                    {option}
                  </option>
                ))}
              </select>
              {initialDeal?.contactType && !isAllowedContactType(initialDeal.contactType) ? (
                <p className="mt-1 text-xs text-slate-500">
                  Valor histórico preservado até você escolher Receptivo ou Ativo.
                </p>
              ) : null}
            </div>
            <div>
              <Label htmlFor="city">Cidade</Label>
              <Input
                id="city"
                value={form.city}
                onChange={(event) => setForm({ ...form, city: event.target.value })}
              />
            </div>
            <div>
              <Label htmlFor="neighborhood">Bairro</Label>
              <Input
                id="neighborhood"
                value={form.neighborhood}
                onChange={(event) => setForm({ ...form, neighborhood: event.target.value })}
              />
            </div>
            <div>
              <Label htmlFor="ownerMemberId">Responsável</Label>
              <select
                id="ownerMemberId"
                className="h-11 w-full rounded-xl border border-slate-700 bg-slate-950/60 px-3 text-sm vx-readable-on-navy"
                value={form.ownerMemberId}
                onChange={(event) => setForm({ ...form, ownerMemberId: event.target.value })}
              >
                <option value="">Sem responsável</option>
                {members.map((member) => (
                  <option key={member.id} value={member.id}>
                    {member.displayName ?? member.user.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <Label htmlFor="priority">Prioridade</Label>
              <select
                id="priority"
                className="h-11 w-full rounded-xl border border-slate-700 bg-slate-950/60 px-3 text-sm vx-readable-on-navy"
                value={form.priority}
                onChange={(event) =>
                  setForm({ ...form, priority: event.target.value as DealPriority })
                }
              >
                {Object.entries(priorityLabels).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
            </div>
            {resolvedKind === "billing" ? (
            <div>
              <Label htmlFor="valueCents">Valor estimado (R$)</Label>
              <Input
                id="valueCents"
                inputMode="decimal"
                value={form.valueCents}
                onChange={(event) => setForm({ ...form, valueCents: event.target.value })}
              />
            </div>
            ) : null}
            {mode === "create" ? (
              <div>
                <Label htmlFor="stageCode">Etapa inicial</Label>
                <select
                  id="stageCode"
                  className="h-11 w-full rounded-xl border border-slate-700 bg-slate-950/60 px-3 text-sm vx-readable-on-navy"
                  value={form.stageCode}
                  onChange={(event) => setForm({ ...form, stageCode: event.target.value })}
                >
                  {stageOptions.map((stage) => (
                    <option key={stage.code} value={stage.code}>
                      {stage.name}
                    </option>
                  ))}
                </select>
              </div>
            ) : null}
            <div>
              <Label htmlFor="nextAction">Próxima ação</Label>
              <Input
                id="nextAction"
                value={form.nextAction}
                onChange={(event) => setForm({ ...form, nextAction: event.target.value })}
              />
            </div>
            <div>
              <Label htmlFor="nextActionAt">Data da próxima ação</Label>
              <Input
                id="nextActionAt"
                type="datetime-local"
                value={form.nextActionAt}
                onChange={(event) => setForm({ ...form, nextActionAt: event.target.value })}
              />
            </div>
            <div className="md:col-span-2">
              <Label htmlFor="notes">Observações</Label>
              <Textarea
                id="notes"
                value={form.notes}
                onChange={(event) => setForm({ ...form, notes: event.target.value })}
              />
            </div>
          </div>

          {error ? <p className="text-sm text-red-400">{error}</p> : null}

          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={onClose} disabled={saving}>
              Cancelar
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? "Salvando..." : mode === "create" ? copy.createSubmit : copy.saveSubmit}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

type DealDetailDialogProps = {
  open: boolean;
  kind?: FunnelBoardKind;
  deal: DealDetail | null;
  loading?: boolean;
  onClose: () => void;
  onEdit: (deal: DealSummary) => void;
  onRestore?: (deal: DealSummary) => void;
  onConfirmPayment?: (payload: {
    amountCents: number;
    paidAt: string;
    reference: string;
    notes: string;
  }) => Promise<void>;
  onReverseSuccess?: (reason: string) => Promise<void>;
  onDelete?: (deal: DealSummary) => Promise<void>;
  canDelete?: boolean;
  paymentError?: string;
  paymentSaving?: boolean;
};

export function DealDetailDialog({
  open,
  kind,
  deal,
  loading = false,
  onClose,
  onEdit,
  onRestore,
  onConfirmPayment,
  onReverseSuccess,
  onDelete,
  canDelete = false,
  paymentError = "",
  paymentSaving = false,
}: DealDetailDialogProps) {
  const resolvedKind = useResolvedFunnelBoardKind(kind);
  const cancelDeleteRef = useRef<HTMLButtonElement>(null);
  const [amount, setAmount] = useState("");
  const [paidAt, setPaidAt] = useState("");
  const [reference, setReference] = useState("");
  const [notes, setNotes] = useState("");
  const [reverseReason, setReverseReason] = useState("");
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState("");
  const showDelete = Boolean(canDelete && onDelete);

  useEffect(() => {
    if (open) {
      setAmount("");
      setPaidAt("");
      setReference("");
      setNotes("");
      setReverseReason("");
      setConfirmDelete(false);
      setDeleting(false);
      setDeleteError("");
    }
  }, [open, deal?.id]);

  function closeConfirm() {
    if (deleting) return;
    setConfirmDelete(false);
    setDeleteError("");
  }

  async function confirmPermanentDelete() {
    if (!deal || !onDelete || deleting) return;
    setDeleting(true);
    setDeleteError("");
    try {
      await onDelete(deal);
      setConfirmDelete(false);
    } catch (err) {
      setDeleteError(
        err instanceof Error
          ? err.message
          : resolvedKind === "billing"
            ? "Não foi possível excluir o cartão."
            : "Não foi possível excluir a oportunidade.",
      );
    } finally {
      setDeleting(false);
    }
  }

  const activePayment = deal?.paymentConfirmations?.find((item) => !item.reversedAt);
  return (
    <>
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next && (confirmDelete || deleting)) return;
        if (!next) onClose();
      }}
    >
      <DialogContent className="max-w-3xl" disableDismiss={confirmDelete || deleting}>
        <DialogHeader>
          <DialogTitle>{deal?.title ?? funnelBoardCopy(resolvedKind).detailFallback}</DialogTitle>
          <DialogDescription>
            {deal ? ownerLabel(deal) : "Carregando informações..."}
          </DialogDescription>
        </DialogHeader>

        {loading || !deal ? (
          <div className="p-6 text-sm text-slate-400">Carregando detalhes...</div>
        ) : (
          <div className="space-y-6 p-6 pt-0">
            <div className="grid gap-3 md:grid-cols-2 text-sm">
              <p><span className="text-slate-500">Etapa:</span> {deal.stage.name}</p>
              <p><span className="text-slate-500">Prioridade:</span> {priorityLabels[deal.priority]}</p>
              <p><span className="text-slate-500">Telefone:</span> {deal.phone ?? "—"}</p>
              <p><span className="text-slate-500">E-mail:</span> {deal.email ?? "—"}</p>
              <p>
                <span className="text-slate-500">{resolvedKind === "billing" ? "Meio de entrada" : "Origem"}:</span>{" "}
                {deal.entrySource ?? "—"}
              </p>
              {showsCommercialAttribution(resolvedKind) ? (
                <p>
                  <span className="text-slate-500">Campanha:</span>{" "}
                  {deal.campaign
                    ? `${deal.campaign.name} (${CAMPAIGN_STATUS_LABELS[deal.campaign.status as keyof typeof CAMPAIGN_STATUS_LABELS] ?? deal.campaign.status})`
                    : "Sem campanha"}
                </p>
              ) : null}
              <p><span className="text-slate-500">Tipo de cliente:</span> {deal.clientType ?? "—"}</p>
              <p><span className="text-slate-500">Cidade:</span> {deal.city ?? "—"}</p>
              <p><span className="text-slate-500">Bairro:</span> {deal.neighborhood ?? "—"}</p>
              <p><span className="text-slate-500">Próxima ação:</span> {deal.nextAction ?? "—"}</p>
              <p>
                <span className="text-slate-500">Vencimento:</span>{" "}
                {deal.nextActionAt
                  ? new Date(deal.nextActionAt).toLocaleString("pt-BR")
                  : "—"}
              </p>
            </div>

            {deal.notes ? (
              <div>
                <h3 className="mb-2 text-sm font-semibold text-white">Observações</h3>
                <p className="whitespace-pre-wrap text-sm text-slate-300">{deal.notes}</p>
              </div>
            ) : null}

            <div className="rounded-2xl border border-slate-800 p-4">
              <h3 className="mb-2 text-sm font-semibold text-white">Sucesso — primeiro pagamento confirmado</h3>
              <p className="mb-3 text-xs text-slate-400">
                Confirmação local e auditável. Não consulta banco nem liquida cobrança externa. Taxa de instalação não qualifica.
              </p>
              {activePayment ? (
                <div className="space-y-2 text-sm">
                  <p>Origem: {activePayment.source === "MANUAL" ? "manual autorizada" : "fatura paga"}</p>
                  <p>Valor: {(activePayment.amountCents / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" })}</p>
                  <p>Pago em: {new Date(activePayment.paidAt).toLocaleString("pt-BR")}</p>
                  <p>Referência: {activePayment.reference ?? "—"}</p>
                  {onReverseSuccess ? (
                    <form
                      className="space-y-2 pt-2"
                      onSubmit={async (event) => {
                        event.preventDefault();
                        await onReverseSuccess(reverseReason.trim());
                      }}
                    >
                      <Label htmlFor="reverseReason">Motivo da correção/estorno</Label>
                      <Textarea id="reverseReason" value={reverseReason} onChange={(event) => setReverseReason(event.target.value)} />
                      <Button type="submit" variant="secondary" disabled={paymentSaving || !reverseReason.trim()}>
                        Retirar condição atual de sucesso
                      </Button>
                    </form>
                  ) : null}
                </div>
              ) : onConfirmPayment ? (
                <form
                  className="grid gap-3 md:grid-cols-2"
                  onSubmit={async (event) => {
                    event.preventDefault();
                    await onConfirmPayment({
                      amountCents: Math.round(Number(amount.replace(",", ".")) * 100),
                      paidAt: paidAt ? new Date(paidAt).toISOString() : new Date().toISOString(),
                      reference,
                      notes,
                    });
                  }}
                >
                  <div>
                    <Label htmlFor="payAmount">Valor pago (R$)</Label>
                    <Input id="payAmount" required inputMode="decimal" value={amount} onChange={(event) => setAmount(event.target.value)} />
                  </div>
                  <div>
                    <Label htmlFor="payAt">Data do pagamento</Label>
                    <Input id="payAt" type="datetime-local" value={paidAt} onChange={(event) => setPaidAt(event.target.value)} />
                  </div>
                  <div className="md:col-span-2">
                    <Label htmlFor="payRef">Referência (protocolo, recibo ou documento)</Label>
                    <Input id="payRef" required value={reference} onChange={(event) => setReference(event.target.value)} />
                  </div>
                  <div className="md:col-span-2">
                    <Label htmlFor="payNotes">Observação da verificação</Label>
                    <Textarea id="payNotes" value={notes} onChange={(event) => setNotes(event.target.value)} />
                  </div>
                  <div className="md:col-span-2">
                    <Button type="submit" disabled={paymentSaving}>
                      {paymentSaving ? "Registrando..." : "Registrar confirmação manual"}
                    </Button>
                  </div>
                </form>
              ) : null}
              {paymentError ? <p className="mt-2 text-sm text-red-400">{paymentError}</p> : null}
            </div>

            {deal.history && deal.history.length > 0 ? (
              <div>
                <h3 className="mb-2 text-sm font-semibold text-white">Histórico</h3>
                <ul className="max-h-48 space-y-2 overflow-y-auto text-sm text-slate-400">
                  {deal.history.map((entry) => (
                    <li key={entry.id} className="rounded-xl border border-slate-800 px-3 py-2">
                      <p className="text-white">{entry.action}</p>
                      <p className="text-xs">
                        {entry.actor?.displayName ?? entry.actor?.user.name ?? "Sistema"} ·{" "}
                        {new Date(entry.createdAt).toLocaleString("pt-BR")}
                      </p>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}

            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex justify-start">
                {showDelete ? (
                  <Button
                    type="button"
                    variant="danger"
                    className={
                      resolvedKind === "billing"
                        ? "border border-red-500/50 bg-red-950/50 text-red-200 hover:bg-red-950/80"
                        : undefined
                    }
                    onClick={() => {
                      setDeleteError("");
                      setConfirmDelete(true);
                    }}
                  >
                    {resolvedKind === "billing" ? (
                      <>
                        <Trash2 size={16} aria-hidden />
                        Excluir cartão
                      </>
                    ) : (
                      "Deletar"
                    )}
                  </Button>
                ) : null}
              </div>
              <div className="flex flex-wrap justify-end gap-2">
                <Button type="button" variant="secondary" onClick={onClose}>
                  Fechar
                </Button>
                {deal.archivedAt && onRestore ? (
                  <Button type="button" variant="secondary" onClick={() => onRestore(deal)}>
                    Restaurar
                  </Button>
                ) : null}
                {!deal.archivedAt && deal.status === "OPEN" ? (
                  <Button type="button" onClick={() => onEdit(deal)}>
                    Editar
                  </Button>
                ) : null}
              </div>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
    <Dialog
      open={confirmDelete}
      onOpenChange={(next) => {
        if (!next) closeConfirm();
      }}
    >
      <DialogContent
        className="z-[70] max-w-lg"
        overlayClassName="z-[60]"
        role="alertdialog"
        disableDismiss={deleting}
        onOpenAutoFocus={(event) => {
          event.preventDefault();
          cancelDeleteRef.current?.focus();
        }}
      >
        <DialogHeader>
          <DialogTitle>
            {resolvedKind === "billing" ? (
              <span className="inline-flex items-center gap-2">
                <AlertTriangle className="h-5 w-5 shrink-0 text-red-400" aria-hidden />
                Excluir cartão definitivamente?
              </span>
            ) : (
              "Excluir oportunidade permanentemente?"
            )}
          </DialogTitle>
          <DialogDescription>
            {deal
              ? resolvedKind === "billing"
                ? `Você está prestes a excluir permanentemente o cartão “${deal.title}” da Régua de Cobranças.`
                : `Tem certeza de que deseja excluir a oportunidade “${deal.title}”? Esta ação é permanente e não poderá ser desfeita.`
              : null}
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-4 p-6">
          <p className="text-sm text-slate-300">
            {resolvedKind === "billing" ? (
              <>
                <strong className="font-semibold text-red-300">Atenção: esta ação é irreversível.</strong> Após a
                confirmação, o cartão será excluído definitivamente e não poderá ser restaurado pela plataforma.
                Clientes, contratos, faturas e pagamentos vinculados permanecem preservados. Deseja realmente
                prosseguir com a exclusão?
              </>
            ) : (
              "A campanha, a origem de venda e os cadastros de cliente ou contato relacionados não serão excluídos."
            )}
          </p>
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
              onClick={closeConfirm}
            >
              Não, cancelar
            </Button>
            <Button
              type="button"
              variant="danger"
              disabled={deleting}
              aria-busy={deleting}
              onClick={() => void confirmPermanentDelete()}
            >
              {deleting
                ? resolvedKind === "billing"
                  ? "Excluindo cartão..."
                  : "Excluindo..."
                : resolvedKind === "billing"
                  ? "Sim, excluir definitivamente"
                  : "Sim, excluir permanentemente"}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
    </>
  );
}

type MarkLostDialogProps = {
  open: boolean;
  deal: DealSummary | null;
  saving?: boolean;
  error?: string;
  onClose: () => void;
  onSubmit: (lossReason: string) => Promise<void>;
};

export function MarkLostDialog({
  open,
  deal,
  saving = false,
  error = "",
  onClose,
  onSubmit,
}: MarkLostDialogProps) {
  const [lossReason, setLossReason] = useState("");

  useEffect(() => {
    if (open) setLossReason("");
  }, [open, deal?.id]);

  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>Marcar como perdida</DialogTitle>
          <DialogDescription>
            {deal ? `Informe o motivo da perda para "${deal.title}".` : ""}
          </DialogDescription>
        </DialogHeader>
        <form
          className="space-y-4 p-6 pt-0"
          onSubmit={async (event) => {
            event.preventDefault();
            await onSubmit(lossReason.trim());
          }}
        >
          <div>
            <Label htmlFor="lossReason">Motivo da perda</Label>
            <Textarea
              id="lossReason"
              required
              value={lossReason}
              onChange={(event) => setLossReason(event.target.value)}
            />
          </div>
          {error ? <p className="text-sm text-red-400">{error}</p> : null}
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={onClose} disabled={saving}>
              Cancelar
            </Button>
            <Button type="submit" variant="danger" disabled={saving || !lossReason.trim()}>
              {saving ? "Salvando..." : "Confirmar perda"}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export { toPayload as dealFormToPayload };
