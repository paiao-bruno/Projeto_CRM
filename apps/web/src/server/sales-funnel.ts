import { DealPriority, DealStatus, Prisma } from "@prisma/client";
import { optionalUuidOrNull, requireUuid } from "./validation";
import { recordAudit } from "./audit";
import {
  SALES_FUNNEL_METRICS_DOC,
  SALES_FUNNEL_PIPELINE_NAME,
  SALES_FUNNEL_STAGES,
  SALES_FUNNEL_STAGE_CODES,
} from "../../../../shared/sales-funnel.constants";
import { isQualifyingPaidInvoice, successEntryBlockers } from "../lib/payment-qualification";
import { BILLING_COLLECTION_STAGES } from "../lib/billing-collection.constants";
import {
  BILLING_COLLECTION_PIPELINE_NAME,
  parseFunnelBoardKind,
  type FunnelBoardKind,
} from "../lib/funnel-board-kind";
import type { ServerAuthUser } from "./auth";
import { recordDealConversion } from "./funnel-commercial-events";
import { HttpError } from "./http";
import { getPrisma } from "./prisma";
import { resolveClientTypeWrite, resolveContactTypeWrite } from "../lib/deal-classification";

type DealFilters = {
  board?: string;
  search?: string;
  stageCode?: string;
  ownerMemberId?: string;
  entrySource?: string;
  clientType?: string;
  contactType?: string;
  city?: string;
  neighborhood?: string;
  priority?: DealPriority;
  includeArchived?: boolean;
  includeLost?: boolean;
  createdFrom?: Date;
  createdTo?: Date;
};

class SalesFunnelService {
  private get prisma() {
    return getPrisma();
  }

  async getBoard(user: ServerAuthUser, filters: DealFilters = {}) {
    const pipeline = await this.ensurePipeline(user.tenantId, parseFunnelBoardKind(filters.board));
    const where = this.buildDealWhere(user.tenantId, filters);

    const deals = await this.prisma.deal.findMany({
      where: { ...where, pipelineId: pipeline.id },
      orderBy: [{ stageId: "asc" }, { position: "asc" }, { updatedAt: "desc" }],
      include: this.dealInclude(),
    });

    const stages = pipeline.stages.map((stage) => ({
      ...stage,
      deals: deals.filter((deal) => deal.stageId === stage.id),
      count: deals.filter((deal) => deal.stageId === stage.id).length,
    }));

    return {
      pipeline: { id: pipeline.id, name: pipeline.name, isDefault: pipeline.isDefault },
      stages,
    };
  }

  async listDeals(user: ServerAuthUser, query: Record<string, any>) {
    const pipeline = await this.ensurePipeline(user.tenantId, parseFunnelBoardKind(query.board));
    const where = this.buildDealWhere(user.tenantId, {
      ...query,
      createdFrom: query.createdFrom ? new Date(query.createdFrom) : undefined,
      createdTo: query.createdTo ? new Date(query.createdTo) : undefined,
    });
    where.pipelineId = pipeline.id;
    const page = query.page ?? 1;
    const limit = Math.min(query.limit ?? 50, 200);
    const skip = (page - 1) * limit;

    const [items, total] = await Promise.all([
      this.prisma.deal.findMany({
        where,
        skip,
        take: limit,
        orderBy: [{ updatedAt: "desc" }],
        include: this.dealInclude(),
      }),
      this.prisma.deal.count({ where }),
    ]);

    return { items, page, limit, total, totalPages: Math.ceil(total / limit) || 1 };
  }

  async getDeal(user: ServerAuthUser, dealId: string) {
    const deal = await this.prisma.deal.findFirst({
      where: { id: dealId, tenantId: user.tenantId },
      include: {
        ...this.dealInclude(),
        paymentConfirmations: {
          orderBy: { createdAt: "desc" },
          take: 20,
        },
        history: {
          orderBy: { createdAt: "desc" },
          take: 100,
          include: {
            actor: {
              select: { id: true, displayName: true, user: { select: { name: true } } },
            },
          },
        },
      },
    });
    if (!deal) throw new HttpError(404, "Oportunidade não encontrada.");
    return deal;
  }

  async createDeal(user: ServerAuthUser, dto: Record<string, any>) {
    const kind = parseFunnelBoardKind(dto.board);
    const pipeline = await this.ensurePipeline(user.tenantId, kind);
    if (dto.stageCode === SALES_FUNNEL_STAGE_CODES.SUCESSO) {
      throw new HttpError(
        422,
        "Não é possível criar uma oportunidade já em Sucesso. Crie em Ativação e confirme o primeiro pagamento qualificável.",
      );
    }
    const stage =
      pipeline.stages.find((item) => item.code === dto.stageCode) ?? pipeline.stages[0];
    if (!stage) throw new HttpError(400, "Etapa inicial do funil não encontrada.");

    const campaignId = kind === "billing" ? null : await this.resolveCampaignId(user.tenantId, dto);
    const origin = kind === "billing" ? null : await this.resolveSaleOrigin(user.tenantId, dto, null);
    const clientType = this.requireClassification(resolveClientTypeWrite(dto.clientType, null));
    const contactType = this.requireClassification(resolveContactTypeWrite(dto.contactType, null));

    const deal = await this.prisma.deal.create({
      data: {
        tenantId: user.tenantId,
        pipelineId: pipeline.id,
        stageId: stage.id,
        title: dto.title.trim(),
        phone: this.normalizeOptional(dto.phone),
        email: this.normalizeOptional(dto.email),
        clientType,
        entrySource: this.normalizeOptional(dto.entrySource) ?? origin?.name ?? null,
        contactType,
        city: this.normalizeOptional(dto.city),
        neighborhood: this.normalizeOptional(dto.neighborhood),
        priority: dto.priority ?? DealPriority.MEDIUM,
        valueCents: dto.valueCents ?? 0,
        ownerMemberId: dto.ownerMemberId ?? user.memberId,
        nextAction: this.normalizeOptional(dto.nextAction),
        nextActionAt: dto.nextActionAt ? new Date(dto.nextActionAt) : undefined,
        notes: this.normalizeOptional(dto.notes),
        createdByMemberId: user.memberId,
        updatedByMemberId: user.memberId,
        position: await this.nextPosition(user.tenantId, stage.id),
        status: DealStatus.OPEN,
        campaignId,
        saleOriginId: origin?.id ?? null,
      },
      include: this.dealInclude(),
    });

    await this.recordHistory({
      tenantId: user.tenantId,
      dealId: deal.id,
      action: "created",
      actorMemberId: user.memberId,
      newValue: { stageCode: stage.code, title: deal.title },
    });
    return deal;
  }

  async updateDeal(user: ServerAuthUser, dealId: string, dto: Record<string, any>) {
    const existing = await this.requireDeal(user.tenantId, dealId);
    this.assertEditable(existing);
    if (dto.version !== undefined && dto.version !== existing.version) {
      throw new HttpError(
        409,
        "A oportunidade foi alterada por outro usuário. Recarregue e tente novamente.",
      );
    }

    const data: Prisma.DealUpdateInput = {
      updatedByMember: { connect: { id: user.memberId } },
      version: { increment: 1 },
    };
    if (dto.title !== undefined) data.title = dto.title.trim();
    if (dto.phone !== undefined) data.phone = this.normalizeOptional(dto.phone);
    if (dto.email !== undefined) data.email = this.normalizeOptional(dto.email);
    const clientTypeWrite = resolveClientTypeWrite(dto.clientType, existing.clientType);
    if (clientTypeWrite.status === "reject") throw new HttpError(422, clientTypeWrite.message);
    if (clientTypeWrite.status === "ok") data.clientType = clientTypeWrite.value;
    if (dto.entrySource !== undefined) data.entrySource = this.normalizeOptional(dto.entrySource);
    const contactTypeWrite = resolveContactTypeWrite(dto.contactType, existing.contactType);
    if (contactTypeWrite.status === "reject") throw new HttpError(422, contactTypeWrite.message);
    if (contactTypeWrite.status === "ok") data.contactType = contactTypeWrite.value;
    if (dto.city !== undefined) data.city = this.normalizeOptional(dto.city);
    if (dto.neighborhood !== undefined) data.neighborhood = this.normalizeOptional(dto.neighborhood);
    if (dto.priority !== undefined) data.priority = dto.priority;
    if (dto.valueCents !== undefined) data.valueCents = dto.valueCents;
    if (dto.nextAction !== undefined) data.nextAction = this.normalizeOptional(dto.nextAction);
    if (dto.nextActionAt !== undefined) {
      data.nextActionAt = dto.nextActionAt ? new Date(dto.nextActionAt) : null;
    }
    if (dto.notes !== undefined) data.notes = this.normalizeOptional(dto.notes);
    if (dto.ownerMemberId !== undefined) {
      data.ownerMember = dto.ownerMemberId
        ? { connect: { id: dto.ownerMemberId } }
        : { disconnect: true };
    }
    const campaignId = optionalUuidOrNull(dto, "campaignId");
    if (campaignId === null) data.campaign = { disconnect: true };
    else if (campaignId) {
      await this.requireCampaignInTenant(user.tenantId, campaignId);
      data.campaign = { connect: { id: campaignId } };
    }
    const saleOriginId = optionalUuidOrNull(dto, "saleOriginId");
    if (saleOriginId === null) data.saleOrigin = { disconnect: true };
    else if (saleOriginId) {
      const origin = await this.requireActiveOriginForAssignment(
        user.tenantId,
        saleOriginId,
        existing.saleOriginId,
      );
      data.saleOrigin = { connect: { id: origin.id } };
      if (dto.entrySource === undefined) data.entrySource = origin.name;
    }

    const updated = await this.prisma.deal.update({
      where: { id: dealId },
      data,
      include: this.dealInclude(),
    });
    await this.recordHistory({
      tenantId: user.tenantId,
      dealId,
      action: "updated",
      actorMemberId: user.memberId,
    });
    return updated;
  }

  async moveDeal(user: ServerAuthUser, dealId: string, dto: Record<string, any>) {
    const deal = await this.requireDeal(user.tenantId, dealId);
    this.assertEditable(deal);
    if (dto.version !== deal.version) {
      throw new HttpError(
        409,
        "A oportunidade foi alterada por outro usuário. Recarregue e tente novamente.",
      );
    }

    const pipeline = await this.pipelineById(deal.pipelineId);
    const targetStage = pipeline.stages.find((stage) => stage.id === dto.stageId);
    if (!targetStage) throw new HttpError(400, "Etapa de destino inválida.");

    const position = Math.max(0, dto.position ?? 0);
    const previousStageId = deal.stageId;
    const previousPosition = deal.position;
    const currentStage = pipeline.stages.find((stage) => stage.id === deal.stageId);

    if (targetStage.code === SALES_FUNNEL_STAGE_CODES.SUCESSO && currentStage?.code !== SALES_FUNNEL_STAGE_CODES.SUCESSO) {
      await this.assertCanEnterSuccess(user.tenantId, deal);
      const active = await this.findActiveConfirmation(user.tenantId, dealId);
      if (!active && deal.customerId) {
        const invoices = await this.prisma.invoice.findMany({
          where: { tenantId: user.tenantId, customerId: deal.customerId, deletedAt: null, status: "PAID" },
          orderBy: { paidAt: "asc" },
        });
        const qualifying = invoices.find((item) => isQualifyingPaidInvoice(item));
        if (qualifying) {
          await this.prisma.dealPaymentConfirmation.create({
            data: {
              tenantId: user.tenantId,
              dealId,
              invoiceId: qualifying.id,
              source: "INVOICE",
              amountCents: qualifying.amountCents ?? 0,
              paidAt: qualifying.paidAt ?? new Date(),
              reference: qualifying.externalId ?? qualifying.id,
              notes: `Confirmação a partir da fatura local ${qualifying.id}.`,
              actorMemberId: user.memberId,
            },
          });
        }
      }
    }

    const wonStage =
      targetStage.code === SALES_FUNNEL_STAGE_CODES.ATIVACAO ||
      targetStage.code === SALES_FUNNEL_STAGE_CODES.SUCESSO;

    await this.prisma.$transaction(async (tx) => {
      if (targetStage.id === previousStageId) {
        await this.reorderWithinStage(tx, user.tenantId, targetStage.id, dealId, position);
      } else {
        await this.reorderAfterRemoval(tx, user.tenantId, previousStageId, dealId, previousPosition);
        await this.makeRoomAtPosition(tx, user.tenantId, targetStage.id, position);
      }

      await tx.deal.update({
        where: { id: dealId },
        data: {
          stageId: targetStage.id,
          position,
          updatedByMemberId: user.memberId,
          version: { increment: 1 },
          status: wonStage ? DealStatus.WON : DealStatus.OPEN,
          wonAt: wonStage ? deal.wonAt ?? new Date() : deal.wonAt,
        },
      });
      if (targetStage.code === SALES_FUNNEL_STAGE_CODES.SUCESSO) {
        await recordDealConversion(tx, {
          tenantId: user.tenantId,
          dealId,
          customerId: deal.customerId,
        });
      }
    });

    await this.recordHistory({
      tenantId: user.tenantId,
      dealId,
      action: "stage_changed",
      fieldName: "stageId",
      actorMemberId: user.memberId,
      previousValue: { stageId: previousStageId, position: previousPosition },
      newValue: { stageId: targetStage.id, position, stageCode: targetStage.code },
    });

    if (
      targetStage.code === SALES_FUNNEL_STAGE_CODES.ATIVACAO &&
      currentStage?.code !== SALES_FUNNEL_STAGE_CODES.SUCESSO
    ) {
      await this.tryAutoEnterSuccess(user, dealId).catch(() => undefined);
    }
    return this.getDeal(user, dealId);
  }

  async markLost(user: ServerAuthUser, dealId: string, dto: Record<string, any>) {
    const deal = await this.requireDeal(user.tenantId, dealId);
    this.assertEditable(deal);
    if (dto.version !== undefined && dto.version !== deal.version) {
      throw new HttpError(
        409,
        "A oportunidade foi alterada por outro usuário. Recarregue e tente novamente.",
      );
    }
    const lossReason = dto.lossReason.trim();
    if (!lossReason) throw new HttpError(400, "Informe o motivo da perda.");

    const updated = await this.prisma.deal.update({
      where: { id: dealId },
      data: {
        status: DealStatus.LOST,
        lossReason,
        lostAt: new Date(),
        lostByMemberId: user.memberId,
        updatedByMemberId: user.memberId,
        version: { increment: 1 },
      },
      include: this.dealInclude(),
    });
    await this.recordHistory({
      tenantId: user.tenantId,
      dealId,
      action: "marked_lost",
      fieldName: "status",
      actorMemberId: user.memberId,
      previousValue: { status: deal.status },
      newValue: { status: DealStatus.LOST, lossReason },
    });
    return updated;
  }

  async archiveDeal(user: ServerAuthUser, dealId: string) {
    const deal = await this.requireDeal(user.tenantId, dealId);
    if (deal.archivedAt) return this.getDeal(user, dealId);

    await this.prisma.deal.update({
      where: { id: dealId },
      data: {
        archivedAt: new Date(),
        archivedByMemberId: user.memberId,
        updatedByMemberId: user.memberId,
        version: { increment: 1 },
      },
    });
    await this.recordHistory({
      tenantId: user.tenantId,
      dealId,
      action: "archived",
      actorMemberId: user.memberId,
    });
    return this.getDeal(user, dealId);
  }

  async removeDeal(user: ServerAuthUser, dealId: string, kind: FunnelBoardKind = "sales") {
    const existing = await this.requireDeal(user.tenantId, requireUuid(dealId));
    const missingLabel = kind === "billing" ? "Cartão não encontrado." : "Oportunidade não encontrada.";
    try {
      return await this.prisma.$transaction(async (tx) => {
        const current = await tx.deal.findFirst({
          where: { id: existing.id, tenantId: user.tenantId },
        });
        if (!current) throw new HttpError(404, missingLabel);

        const pipeline = await tx.pipeline.findFirst({
          where: { id: current.pipelineId, tenantId: user.tenantId },
          select: { name: true },
        });
        const isBillingPipeline = pipeline?.name === BILLING_COLLECTION_PIPELINE_NAME;
        if (kind === "billing" ? !isBillingPipeline : isBillingPipeline) {
          throw new HttpError(404, missingLabel);
        }

        const unlinkedPayments = await tx.dealPaymentConfirmation.updateMany({
          where: { tenantId: user.tenantId, dealId: current.id },
          data: { dealId: null },
        });
        await tx.funnelCommercialEvent.updateMany({
          where: { tenantId: user.tenantId, dealId: current.id },
          data: { dealId: null },
        });
        await tx.deal.delete({ where: { id: current.id } });
        await recordAudit(tx, user, "deal.deleted", "Deal", current.id, {
          board: kind,
          unlinkedPayments: unlinkedPayments.count,
          ...(kind === "billing"
            ? {}
            : {
                title: current.title,
                campaignId: current.campaignId,
                saleOriginId: current.saleOriginId,
                customerId: current.customerId,
                leadId: current.leadId,
              }),
        });
        return { id: current.id, deleted: true as const, unlinkedPayments: unlinkedPayments.count };
      });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2025") {
        throw new HttpError(404, missingLabel);
      }
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2003") {
        throw new HttpError(
          409,
          kind === "billing"
            ? "Este cartão não pode ser excluído definitivamente porque possui registros vinculados que precisam ser preservados."
            : "Não foi possível excluir a oportunidade: ainda há vínculos que impedem a remoção.",
        );
      }
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        (error.code === "P2011" || error.code === "P2032")
      ) {
        throw new HttpError(
          409,
          "Não foi possível preservar as confirmações de pagamento: aplique a migration deal_payment_set_null em banco isolado.",
        );
      }
      throw error;
    }
  }

  async restoreDeal(user: ServerAuthUser, dealId: string) {
    const deal = await this.requireDeal(user.tenantId, dealId);
    if (!deal.archivedAt) return this.getDeal(user, dealId);

    await this.prisma.deal.update({
      where: { id: dealId },
      data: {
        archivedAt: null,
        archivedByMemberId: null,
        updatedByMemberId: user.memberId,
        version: { increment: 1 },
      },
    });
    await this.recordHistory({
      tenantId: user.tenantId,
      dealId,
      action: "restored",
      actorMemberId: user.memberId,
    });
    return this.getDeal(user, dealId);
  }

  async confirmPayment(user: ServerAuthUser, dealId: string, dto: Record<string, any>) {
    const deal = await this.requireDeal(user.tenantId, dealId);
    this.assertEditable(deal);
    const pipeline = await this.pipelineById(deal.pipelineId);
    const currentStage = pipeline.stages.find((stage) => stage.id === deal.stageId);

    const invoiceId = typeof dto.invoiceId === "string" && dto.invoiceId ? dto.invoiceId : undefined;
    const amountCents = Number(dto.amountCents);
    const paidAt = dto.paidAt ? new Date(dto.paidAt) : new Date();
    const reference = typeof dto.reference === "string" ? dto.reference.trim() : "";
    const notes = typeof dto.notes === "string" ? dto.notes.trim() : "";

    let invoice = null;
    if (invoiceId) {
      invoice = await this.prisma.invoice.findFirst({
        where: { id: invoiceId, tenantId: user.tenantId, deletedAt: null },
      });
      if (!invoice) throw new HttpError(404, "Fatura não encontrada nesta organização.");
      if (deal.customerId && invoice.customerId !== deal.customerId) {
        throw new HttpError(422, "A fatura pertence a outro cliente; não pode confirmar esta oportunidade.");
      }
      if (!isQualifyingPaidInvoice(invoice)) {
        throw new HttpError(422, "A fatura não é um pagamento qualificável (precisa estar paga, com valor e sem ser taxa de instalação).");
      }
    } else {
      if (!Number.isFinite(amountCents) || amountCents <= 0) {
        throw new HttpError(422, "Informe o valor do pagamento qualificável em centavos.");
      }
      if (!reference) throw new HttpError(422, "Informe a referência da confirmação manual (documento, protocolo ou recibo).");
      if (Number.isNaN(paidAt.getTime())) throw new HttpError(422, "Data de pagamento inválida.");
    }

    const existing = await this.findActiveConfirmation(user.tenantId, dealId);
    if (existing) {
      if (invoice && existing.invoiceId === invoice.id) return this.getDeal(user, dealId);
      if (!invoice && existing.source === "MANUAL" && existing.reference === reference && existing.amountCents === amountCents) {
        return this.getDeal(user, dealId);
      }
      throw new HttpError(409, "Já existe uma confirmação válida nesta oportunidade. Estorne-a antes de registrar outra.");
    }

    const source = invoice ? "INVOICE" : "MANUAL";
    await this.prisma.dealPaymentConfirmation.create({
      data: {
        tenantId: user.tenantId,
        dealId,
        invoiceId: invoice?.id,
        source,
        amountCents: invoice?.amountCents ?? amountCents,
        paidAt: invoice?.paidAt ?? paidAt,
        reference: invoice ? invoice.externalId ?? invoice.id : reference,
        notes: invoice
          ? `Confirmação a partir da fatura local ${invoice.id}.`
          : `Confirmação manual autorizada. ${notes}`.trim(),
        actorMemberId: user.memberId,
      },
    });
    await this.recordHistory({
      tenantId: user.tenantId,
      dealId,
      action: "payment_confirmed",
      actorMemberId: user.memberId,
      newValue: { source, invoiceId: invoice?.id ?? null, amountCents: invoice?.amountCents ?? amountCents },
    });

    if (currentStage?.code === SALES_FUNNEL_STAGE_CODES.ATIVACAO) {
      const successStage = pipeline.stages.find((stage) => stage.code === SALES_FUNNEL_STAGE_CODES.SUCESSO);
      if (successStage) {
        const latest = await this.requireDeal(user.tenantId, dealId);
        await this.moveDeal(user, dealId, {
          stageId: successStage.id,
          position: 0,
          version: latest.version,
        });
      }
    }
    return this.getDeal(user, dealId);
  }

  async reverseSuccess(user: ServerAuthUser, dealId: string, dto: Record<string, any>) {
    const deal = await this.requireDeal(user.tenantId, dealId);
    const reason = typeof dto.reason === "string" ? dto.reason.trim() : "";
    if (!reason) throw new HttpError(422, "Informe o motivo da correção ou estorno da confirmação.");

    const active = await this.findActiveConfirmation(user.tenantId, dealId);
    if (!active) throw new HttpError(404, "Não há confirmação válida para reverter.");

    await this.prisma.dealPaymentConfirmation.update({
      where: { id: active.id },
      data: {
        reversedAt: new Date(),
        reversedByMemberId: user.memberId,
        reverseReason: reason,
      },
    });
    await this.recordHistory({
      tenantId: user.tenantId,
      dealId,
      action: "payment_reversed",
      actorMemberId: user.memberId,
      previousValue: { confirmationId: active.id, source: active.source },
      newValue: { reason },
    });

    const pipeline = await this.pipelineById(deal.pipelineId);
    const current = pipeline.stages.find((stage) => stage.id === deal.stageId);
    const activation = pipeline.stages.find((stage) => stage.code === SALES_FUNNEL_STAGE_CODES.ATIVACAO);
    if (current?.code === SALES_FUNNEL_STAGE_CODES.SUCESSO && activation) {
      const latest = await this.requireDeal(user.tenantId, dealId);
      await this.moveDeal(user, dealId, {
        stageId: activation.id,
        position: 0,
        version: latest.version,
      });
    }
    return this.getDeal(user, dealId);
  }

  async tryAdvanceFromPaidInvoice(user: ServerAuthUser, invoice: {
    id: string;
    customerId: string;
    status: string;
    paidAt: Date | null;
    amountCents: number | null;
    origin?: string | null;
    metadata?: unknown;
    deletedAt?: Date | null;
  }) {
    if (!isQualifyingPaidInvoice(invoice)) return { advanced: 0, pendingReview: 0 };
    const pipeline = await this.ensureDefaultPipeline(user.tenantId);
    const activation = pipeline.stages.find((stage) => stage.code === SALES_FUNNEL_STAGE_CODES.ATIVACAO);
    if (!activation) return { advanced: 0, pendingReview: 0 };

    const candidates = await this.prisma.deal.findMany({
      where: {
        tenantId: user.tenantId,
        customerId: invoice.customerId,
        stageId: activation.id,
        archivedAt: null,
        status: { not: DealStatus.LOST },
      },
    });
    if (candidates.length === 0) return { advanced: 0, pendingReview: 0 };
    if (candidates.length > 1) {
      await this.recordHistory({
        tenantId: user.tenantId,
        dealId: candidates[0].id,
        action: "payment_reconciliation_pending",
        actorMemberId: user.memberId,
        newValue: { invoiceId: invoice.id, candidateDealIds: candidates.map((item) => item.id) },
      });
      return { advanced: 0, pendingReview: candidates.length };
    }

    const deal = candidates[0];
    try {
      await this.confirmPayment(user, deal.id, { invoiceId: invoice.id });
      return { advanced: 1, pendingReview: 0 };
    } catch {
      return { advanced: 0, pendingReview: 0 };
    }
  }

  async listMembers(tenantId: string) {
    return this.prisma.tenantMember.findMany({
      where: { tenantId, status: "ACTIVE" },
      select: {
        id: true,
        displayName: true,
        jobTitle: true,
        user: { select: { id: true, name: true, email: true } },
      },
      orderBy: [{ displayName: "asc" }, { user: { name: "asc" } }],
    });
  }

  async ensurePipeline(tenantId: string, kind: FunnelBoardKind = "sales") {
    if (kind !== "billing") return this.ensureDefaultPipeline(tenantId);
    const existing = await this.prisma.pipeline.findFirst({
      where: { tenantId, name: BILLING_COLLECTION_PIPELINE_NAME },
      include: { stages: { orderBy: { position: "asc" } } },
    });
    if (existing && existing.stages.length > 0) {
      await this.ensureStageCodes(existing.id, existing.stages, BILLING_COLLECTION_STAGES);
      return this.prisma.pipeline.findFirstOrThrow({
        where: { id: existing.id },
        include: { stages: { orderBy: { position: "asc" } } },
      });
    }
    return this.prisma.pipeline.create({
      data: {
        tenantId,
        name: BILLING_COLLECTION_PIPELINE_NAME,
        isDefault: false,
        stages: {
          create: BILLING_COLLECTION_STAGES.map((stage) => ({
            tenantId,
            name: stage.name,
            code: stage.code,
            position: stage.position,
            color: stage.color,
          })),
        },
      },
      include: { stages: { orderBy: { position: "asc" } } },
    });
  }

  private pipelineById(pipelineId: string) {
    return this.prisma.pipeline.findFirstOrThrow({
      where: { id: pipelineId },
      include: { stages: { orderBy: { position: "asc" } } },
    });
  }

  async ensureDefaultPipeline(tenantId: string) {
    const existing = await this.prisma.pipeline.findFirst({
      where: { tenantId, isDefault: true },
      include: { stages: { orderBy: { position: "asc" } } },
    });

    if (existing && existing.stages.length > 0) {
      await this.ensureStageCodes(existing.id, existing.stages, SALES_FUNNEL_STAGES);
      return this.prisma.pipeline.findFirstOrThrow({
        where: { id: existing.id },
        include: { stages: { orderBy: { position: "asc" } } },
      });
    }

    return this.prisma.pipeline.create({
      data: {
        tenantId,
        name: SALES_FUNNEL_PIPELINE_NAME,
        isDefault: true,
        stages: {
          create: SALES_FUNNEL_STAGES.map((stage) => ({
            tenantId,
            name: stage.name,
            code: stage.code,
            position: stage.position,
            color: stage.color,
          })),
        },
      },
      include: { stages: { orderBy: { position: "asc" } } },
    });
  }

  private async ensureStageCodes(
    pipelineId: string,
    stages: Array<{ id: string; tenantId?: string; code: string | null; name: string; position: number }>,
    definitions: ReadonlyArray<{ code: string; name: string; position: number; color: string }> = SALES_FUNNEL_STAGES,
  ) {
    const owned = [...stages];
    const tenantId = owned[0]
      ? ((owned[0] as { tenantId?: string }).tenantId ??
        (await this.prisma.pipeline.findUnique({ where: { id: pipelineId }, select: { tenantId: true } }))?.tenantId)
      : (await this.prisma.pipeline.findUnique({ where: { id: pipelineId }, select: { tenantId: true } }))?.tenantId;
    if (!tenantId) return;

    for (const definition of definitions) {
      const stage =
        owned.find((item) => item.code === definition.code) ??
        owned.find((item) => item.name === definition.name);
      if (stage && !stage.code) {
        await this.prisma.pipelineStage.update({
          where: { id: stage.id },
          data: { code: definition.code, color: definition.color },
        });
        stage.code = definition.code;
      }
      if (!owned.some((item) => item.code === definition.code || item.name === definition.name)) {
        let position = definition.position;
        while (owned.some((item) => item.position === position)) position += 1;
        const created = await this.prisma.pipelineStage.create({
          data: {
            tenantId,
            pipelineId,
            name: definition.name,
            code: definition.code,
            position,
            color: definition.color,
          },
        });
        owned.push(created);
      }
    }
  }

  private async findActiveConfirmation(tenantId: string, dealId: string) {
    return this.prisma.dealPaymentConfirmation.findFirst({
      where: { tenantId, dealId, reversedAt: null },
      orderBy: { createdAt: "desc" },
    });
  }

  private async hasActivationEvidence(tenantId: string, dealId: string, currentCode: string | null | undefined) {
    if (currentCode === SALES_FUNNEL_STAGE_CODES.ATIVACAO || currentCode === SALES_FUNNEL_STAGE_CODES.SUCESSO) {
      return true;
    }
    const history = await this.prisma.dealHistory.findFirst({
      where: {
        tenantId,
        dealId,
        action: "stage_changed",
        newValue: { path: ["stageCode"], equals: SALES_FUNNEL_STAGE_CODES.ATIVACAO },
      },
    });
    return Boolean(history);
  }

  private async assertCanEnterSuccess(
    tenantId: string,
    deal: { id: string; customerId: string | null; stageId: string; pipelineId: string },
  ) {
    const pipeline = await this.pipelineById(deal.pipelineId);
    const current = pipeline.stages.find((stage) => stage.id === deal.stageId);
    const confirmation = await this.findActiveConfirmation(tenantId, deal.id);
    let invoiceOk = false;
    if (deal.customerId) {
      const invoices = await this.prisma.invoice.findMany({
        where: { tenantId, customerId: deal.customerId, deletedAt: null, status: "PAID" },
      });
      invoiceOk = invoices.some((item) => isQualifyingPaidInvoice(item));
    }
    const blockers = successEntryBlockers({
      currentStageCode: current?.code,
      hasActivationEvidence: await this.hasActivationEvidence(tenantId, deal.id, current?.code),
      hasQualifyingPayment: Boolean(confirmation) || invoiceOk,
    });
    if (blockers.length) throw new HttpError(422, blockers);
  }

  private async tryAutoEnterSuccess(user: ServerAuthUser, dealId: string) {
    const deal = await this.requireDeal(user.tenantId, dealId);
    if (!deal.customerId) return;
    const invoices = await this.prisma.invoice.findMany({
      where: { tenantId: user.tenantId, customerId: deal.customerId, deletedAt: null, status: "PAID" },
      orderBy: { paidAt: "asc" },
    });
    const qualifying = invoices.find((item) => isQualifyingPaidInvoice(item));
    if (!qualifying) return;
    await this.confirmPayment(user, dealId, { invoiceId: qualifying.id });
  }

  private buildDealWhere(tenantId: string, filters: DealFilters): Prisma.DealWhereInput {
    const where: Prisma.DealWhereInput = {
      tenantId,
      archivedAt: filters.includeArchived ? undefined : null,
      status: filters.includeLost ? undefined : { not: DealStatus.LOST },
    };
    if (filters.search?.trim()) {
      const search = filters.search.trim();
      where.OR = [
        { title: { contains: search, mode: "insensitive" } },
        { phone: { contains: search, mode: "insensitive" } },
        { email: { contains: search, mode: "insensitive" } },
        { city: { contains: search, mode: "insensitive" } },
        { neighborhood: { contains: search, mode: "insensitive" } },
      ];
    }
    if (filters.stageCode) where.stage = { code: filters.stageCode };
    if (filters.ownerMemberId) where.ownerMemberId = filters.ownerMemberId;
    if (filters.entrySource) where.entrySource = filters.entrySource;
    if (filters.clientType) where.clientType = filters.clientType;
    if (filters.contactType) where.contactType = filters.contactType;
    if (filters.city) where.city = filters.city;
    if (filters.neighborhood) where.neighborhood = filters.neighborhood;
    if (filters.priority) where.priority = filters.priority;
    if (filters.createdFrom || filters.createdTo) {
      where.createdAt = {
        ...(filters.createdFrom ? { gte: filters.createdFrom } : {}),
        ...(filters.createdTo ? { lte: filters.createdTo } : {}),
      };
    }
    return where;
  }

  private dealInclude() {
    return {
      stage: { select: { id: true, name: true, code: true, color: true, position: true } },
      ownerMember: {
        select: { id: true, displayName: true, user: { select: { name: true } } },
      },
      campaign: {
        select: { id: true, name: true, channel: true, status: true, archivedAt: true },
      },
      saleOrigin: {
        select: { id: true, name: true, active: true },
      },
      paymentConfirmations: {
        where: { reversedAt: null },
        orderBy: { createdAt: "desc" },
        take: 1,
      },
    } satisfies Prisma.DealInclude;
  }

  private async resolveCampaignId(tenantId: string, dto: Record<string, any>) {
    const campaignId = optionalUuidOrNull(dto, "campaignId");
    if (!campaignId) return null;
    await this.requireCampaignInTenant(tenantId, campaignId);
    return campaignId;
  }

  private async resolveSaleOrigin(
    tenantId: string,
    dto: Record<string, any>,
    currentOriginId: string | null,
  ) {
    const saleOriginId = optionalUuidOrNull(dto, "saleOriginId");
    if (!saleOriginId) return null;
    return this.requireActiveOriginForAssignment(tenantId, saleOriginId, currentOriginId);
  }

  private async requireCampaignInTenant(tenantId: string, campaignId: string) {
    const campaign = await this.prisma.campaign.findFirst({
      where: { id: campaignId, tenantId },
      select: { id: true },
    });
    if (!campaign) {
      throw new HttpError(422, "Campanha não encontrada nesta organização.");
    }
    return campaign;
  }

  private async requireActiveOriginForAssignment(
    tenantId: string,
    saleOriginId: string,
    currentOriginId: string | null,
  ) {
    const origin = await this.prisma.saleOrigin.findFirst({
      where: { id: saleOriginId, tenantId },
    });
    if (!origin) throw new HttpError(422, "Origem de venda não encontrada nesta organização.");
    if (!origin.active && origin.id !== currentOriginId) {
      throw new HttpError(422, "Esta origem está inativa e não pode ser atribuída a novas oportunidades.");
    }
    return origin;
  }

  private async requireDeal(tenantId: string, dealId: string) {
    const deal = await this.prisma.deal.findFirst({ where: { id: dealId, tenantId } });
    if (!deal) throw new HttpError(404, "Oportunidade não encontrada.");
    return deal;
  }

  private assertEditable(deal: { archivedAt: Date | null; status: DealStatus }) {
    if (deal.archivedAt) {
      throw new HttpError(403, "Oportunidade arquivada não pode ser alterada.");
    }
    if (deal.status === DealStatus.LOST) {
      throw new HttpError(403, "Oportunidade perdida não pode ser alterada.");
    }
  }

  private normalizeOptional(value?: string | null) {
    const trimmed = value?.trim();
    return trimmed ? trimmed : null;
  }

  private requireClassification(result: ReturnType<typeof resolveClientTypeWrite>) {
    if (result.status === "reject") throw new HttpError(422, result.message);
    if (result.status === "omit") return null;
    return result.value;
  }

  private async nextPosition(tenantId: string, stageId: string) {
    const last = await this.prisma.deal.findFirst({
      where: { tenantId, stageId, archivedAt: null },
      orderBy: { position: "desc" },
      select: { position: true },
    });
    return (last?.position ?? -1) + 1;
  }

  private async reorderWithinStage(
    tx: Prisma.TransactionClient,
    tenantId: string,
    stageId: string,
    dealId: string,
    targetPosition: number,
  ) {
    const siblings = await tx.deal.findMany({
      where: { tenantId, stageId, archivedAt: null, id: { not: dealId } },
      orderBy: { position: "asc" },
      select: { id: true },
    });
    const orderedIds = siblings.map((item) => item.id);
    orderedIds.splice(Math.min(targetPosition, orderedIds.length), 0, dealId);
    await Promise.all(
      orderedIds.map((id, index) => tx.deal.update({ where: { id }, data: { position: index } })),
    );
  }

  private async reorderAfterRemoval(
    tx: Prisma.TransactionClient,
    tenantId: string,
    stageId: string,
    dealId: string,
    removedPosition: number,
  ) {
    await tx.deal.updateMany({
      where: {
        tenantId,
        stageId,
        archivedAt: null,
        id: { not: dealId },
        position: { gt: removedPosition },
      },
      data: { position: { decrement: 1 } },
    });
  }

  private async makeRoomAtPosition(
    tx: Prisma.TransactionClient,
    tenantId: string,
    stageId: string,
    targetPosition: number,
  ) {
    await tx.deal.updateMany({
      where: { tenantId, stageId, archivedAt: null, position: { gte: targetPosition } },
      data: { position: { increment: 1 } },
    });
  }

  private async recordHistory(input: {
    tenantId: string;
    dealId: string;
    action: string;
    fieldName?: string;
    actorMemberId?: string;
    previousValue?: unknown;
    newValue?: unknown;
  }) {
    await this.prisma.dealHistory.create({
      data: {
        tenantId: input.tenantId,
        dealId: input.dealId,
        action: input.action,
        fieldName: input.fieldName,
        actorMemberId: input.actorMemberId,
        previousValue: input.previousValue as Prisma.InputJsonValue | undefined,
        newValue: input.newValue as Prisma.InputJsonValue | undefined,
      },
    });
  }
}

class SalesFunnelMetricsService {
  private get prisma() {
    return getPrisma();
  }

  async getMetrics(tenantId: string, query: Record<string, any>) {
    const createdFrom = query.createdFrom ? new Date(query.createdFrom) : undefined;
    const createdTo = query.createdTo ? new Date(query.createdTo) : undefined;
    const funnel = createSalesFunnelService();
    const pipeline = await funnel.ensurePipeline(tenantId, parseFunnelBoardKind(query.board));

    const baseWhere: Prisma.DealWhereInput = {
      tenantId,
      pipelineId: pipeline.id,
      archivedAt: null,
      ...(createdFrom || createdTo
        ? {
            createdAt: {
              ...(createdFrom ? { gte: createdFrom } : {}),
              ...(createdTo ? { lte: createdTo } : {}),
            },
          }
        : {}),
      ...(query.ownerMemberId ? { ownerMemberId: query.ownerMemberId } : {}),
      ...(query.entrySource ? { entrySource: query.entrySource } : {}),
      ...(query.clientType ? { clientType: query.clientType } : {}),
      ...(query.contactType ? { contactType: query.contactType } : {}),
      ...(query.city ? { city: query.city } : {}),
      ...(query.neighborhood ? { neighborhood: query.neighborhood } : {}),
      ...(query.priority ? { priority: query.priority as DealPriority } : {}),
    };

    const [openCount, wonCount, lostCount, overdueNextAction, withoutOwner, byStage, estimatedValue] =
      await Promise.all([
        this.prisma.deal.count({ where: { ...baseWhere, status: DealStatus.OPEN } }),
        this.prisma.deal.count({ where: { ...baseWhere, status: DealStatus.WON } }),
        this.prisma.deal.count({ where: { ...baseWhere, status: DealStatus.LOST } }),
        this.prisma.deal.count({
          where: {
            ...baseWhere,
            status: DealStatus.OPEN,
            nextActionAt: { lt: new Date() },
          },
        }),
        this.prisma.deal.count({
          where: { ...baseWhere, status: DealStatus.OPEN, ownerMemberId: null },
        }),
        this.prisma.deal.groupBy({
          by: ["stageId"],
          where: { ...baseWhere, status: DealStatus.OPEN },
          _count: { _all: true },
        }),
        this.prisma.deal.aggregate({
          where: { ...baseWhere, status: DealStatus.OPEN },
          _sum: { valueCents: true },
        }),
      ]);

    const stages = await this.prisma.pipelineStage.findMany({
      where: { tenantId, pipelineId: pipeline.id },
      select: { id: true, code: true, name: true, position: true },
      orderBy: { position: "asc" },
    });

    const createdInPeriod = await this.prisma.deal.count({ where: baseWhere });
    const historyWindow = {
      tenantId,
      action: "stage_changed" as const,
      createdAt: {
        ...(createdFrom ? { gte: createdFrom } : {}),
        ...(createdTo ? { lte: createdTo } : {}),
      },
    };
    const [activatedInPeriod, successInPeriod, receivedRevenue] = await Promise.all([
      this.prisma.dealHistory.findMany({
        where: {
          ...historyWindow,
          newValue: { path: ["stageCode"], equals: SALES_FUNNEL_STAGE_CODES.ATIVACAO },
        },
        distinct: ["dealId"],
        select: { dealId: true },
      }).then((rows) => rows.length),
      this.prisma.dealHistory.findMany({
        where: {
          ...historyWindow,
          newValue: { path: ["stageCode"], equals: SALES_FUNNEL_STAGE_CODES.SUCESSO },
        },
        distinct: ["dealId"],
        select: { dealId: true },
      }).then((rows) => rows.length),
      this.prisma.dealPaymentConfirmation.aggregate({
        where: {
          tenantId,
          reversedAt: null,
          paidAt: {
            ...(createdFrom ? { gte: createdFrom } : {}),
            ...(createdTo ? { lte: createdTo } : {}),
          },
        },
        _sum: { amountCents: true },
      }),
    ]);

    const stageCounts = SALES_FUNNEL_STAGES.map((definition) => {
      const stage = stages.find((item) => item.code === definition.code);
      const grouped = byStage.find((item) => item.stageId === stage?.id);
      return {
        code: definition.code,
        name: definition.name,
        count: grouped?._count._all ?? 0,
      };
    });

    const stageConversion = SALES_FUNNEL_STAGES.slice(0, -1).map((stage, index) => {
      const next = SALES_FUNNEL_STAGES[index + 1];
      const reachedCurrent = stageCounts.find((item) => item.code === stage.code)?.count ?? 0;
      const reachedNext = stageCounts.find((item) => item.code === next.code)?.count ?? 0;
      return {
        from: stage.name,
        to: next.name,
        rate: reachedCurrent > 0 ? reachedNext / reachedCurrent : null,
      };
    });

    return {
      definitions: SALES_FUNNEL_METRICS_DOC,
      totals: {
        open: openCount,
        won: wonCount,
        lost: lostCount,
        createdInPeriod,
        activatedInPeriod,
        successInPeriod,
        overdueNextAction,
        withoutOwner,
        estimatedValueCents: estimatedValue._sum.valueCents ?? 0,
        receivedRevenueCents: receivedRevenue._sum.amountCents ?? 0,
        overallConversionRate:
          createdInPeriod > 0 ? activatedInPeriod / createdInPeriod : null,
        successConversionRate:
          createdInPeriod > 0 ? successInPeriod / createdInPeriod : null,
        paymentAmongActivatedRate:
          activatedInPeriod > 0 ? successInPeriod / activatedInPeriod : null,
      },
      byStage: stageCounts,
      stageConversion,
      segments: {
        entrySource: await this.segmentByField(tenantId, "entrySource", baseWhere),
        clientType: await this.segmentByField(tenantId, "clientType", baseWhere),
        contactType: await this.segmentByField(tenantId, "contactType", baseWhere),
        city: await this.segmentByField(tenantId, "city", baseWhere),
        neighborhood: await this.segmentByField(tenantId, "neighborhood", baseWhere),
        owner: await this.segmentByOwner(tenantId, baseWhere),
      },
    };
  }

  private async segmentByField(
    tenantId: string,
    field: "entrySource" | "clientType" | "contactType" | "city" | "neighborhood",
    baseWhere: Prisma.DealWhereInput,
  ) {
    const rows = await this.prisma.deal.groupBy({
      by: [field],
      where: { ...baseWhere, status: DealStatus.OPEN, [field]: { not: null } },
      _count: { _all: true },
      orderBy: { _count: { id: "desc" } },
      take: 20,
    });

    return rows.map((row) => ({
      key: String(row[field] ?? "Sem valor"),
      count: row._count?._all ?? 0,
    }));
  }

  private async segmentByOwner(tenantId: string, baseWhere: Prisma.DealWhereInput) {
    const rows = await this.prisma.deal.groupBy({
      by: ["ownerMemberId"],
      where: { ...baseWhere, status: DealStatus.OPEN },
      _count: { _all: true },
      orderBy: { _count: { id: "desc" } },
      take: 20,
    });

    const members = await this.prisma.tenantMember.findMany({
      where: { tenantId, id: { in: rows.map((row) => row.ownerMemberId).filter(Boolean) as string[] } },
      select: { id: true, displayName: true, user: { select: { name: true } } },
    });

    return rows.map((row) => {
      const member = members.find((item) => item.id === row.ownerMemberId);
      return {
        key: member?.displayName ?? member?.user.name ?? "Sem responsável",
        count: row._count?._all ?? 0,
      };
    });
  }
}

export function createSalesFunnelService() {
  return new SalesFunnelService();
}

export function createSalesFunnelMetricsService() {
  return new SalesFunnelMetricsService();
}
