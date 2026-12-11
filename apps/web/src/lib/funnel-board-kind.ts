export type FunnelBoardKind = "sales" | "billing";

export const BILLING_COLLECTION_PIPELINE_NAME = "Régua de Cobranças";

export function parseFunnelBoardKind(value: unknown): FunnelBoardKind {
  return value === "billing" ? "billing" : "sales";
}

export function showsCommercialAttribution(kind: FunnelBoardKind) {
  return kind !== "billing";
}

/** Cobrança não envia campaignId/saleOriginId (nem null), para não apagar vínculos históricos. */
export function commercialAttributionPayload(
  kind: FunnelBoardKind,
  campaignId: string,
  saleOriginId: string,
): { campaignId: string | null; saleOriginId: string | null } | Record<string, never> {
  if (kind === "billing") return {};
  return {
    campaignId: campaignId || null,
    saleOriginId: saleOriginId || null,
  };
}

export function funnelBoardCopy(kind: FunnelBoardKind) {
  if (kind === "billing") {
    return {
      pageTitle: "Régua de Cobranças",
      pageSubtitle: "Quadro Kanban compartilhado com persistência no servidor.",
      nameLabel: "Nome do Cliente",
      createTitle: "Nova cobrança",
      editTitle: "Editar cobrança",
      formDescription:
        "Cadastre a cobrança manualmente. Mover o cartão não envia mensagem, não quita fatura e não altera o funil de vendas.",
      createButton: "Nova cobrança",
      createSubmit: "Criar cobrança",
      saveSubmit: "Salvar alterações",
      emptyTitle: "Nenhuma cobrança encontrada",
      emptyColumn: "Nenhuma cobrança nesta etapa.",
      emptyHint: "Crie a primeira cobrança ou ajuste os filtros aplicados.",
      emptyCta: "Criar cobrança",
      columnCount: (count: number) => `${count} cobranças`,
      columnCreateAria: (stage: string) => `Nova cobrança em ${stage}`,
      loadError: "Erro ao carregar a régua.",
      createError: "Erro ao criar cobrança.",
      saveError: "Erro ao salvar cobrança.",
      moveError: "Não foi possível mover a cobrança.",
      archiveConfirm: (title: string) => `Arquivar a cobrança "${title}"?`,
      archiveError: "Erro ao arquivar cobrança.",
      lostError: "Erro ao marcar como perdida.",
      restoreError: "Erro ao restaurar cobrança.",
      detailFallback: "Detalhes da cobrança",
      badgeLabel: (count: number) => `${count} no quadro`,
    };
  }
  return {
    pageTitle: "CRM / Funil de Vendas",
    pageSubtitle: "Quadro Kanban compartilhado com persistência no servidor.",
    nameLabel: "Nome do potencial cliente",
    createTitle: "Nova oportunidade",
    editTitle: "Editar oportunidade",
    formDescription: "Cadastre manualmente os dados do potencial cliente e acompanhe no funil.",
    createButton: "Nova oportunidade",
    createSubmit: "Criar oportunidade",
    saveSubmit: "Salvar alterações",
    emptyColumn: "Nenhuma oportunidade nesta etapa.",
    emptyTitle: "Nenhuma oportunidade encontrada",
    emptyHint: "Crie a primeira oportunidade ou ajuste os filtros aplicados.",
    emptyCta: "Criar oportunidade",
    columnCount: (count: number) => `${count} oportunidades`,
    columnCreateAria: (stage: string) => `Nova oportunidade em ${stage}`,
    loadError: "Erro ao carregar o funil.",
    createError: "Erro ao criar oportunidade.",
    saveError: "Erro ao salvar oportunidade.",
    moveError: "Não foi possível mover a oportunidade.",
    archiveConfirm: (title: string) => `Arquivar a oportunidade "${title}"?`,
    archiveError: "Erro ao arquivar oportunidade.",
    lostError: "Erro ao marcar como perdida.",
    restoreError: "Erro ao restaurar oportunidade.",
    detailFallback: "Detalhes da oportunidade",
    badgeLabel: (count: number) => `${count} no quadro`,
  };
}
