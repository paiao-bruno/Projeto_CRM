import {
  SALES_FUNNEL_STAGE_CODES,
  SALES_FUNNEL_STAGES,
  type SalesFunnelStageCode,
} from "./sales-funnel.constants";
import { DATA_VISUALIZATION_PALETTE, dataVizTones, type DataVizTones } from "./data-visualization-palette";

/**
 * Paleta de apresentação da jornada comercial.
 * Um hexadecimal por código estável alimenta três aplicações independentes:
 * preenchimento da faixa, borda do cartão e linha superior da coluna.
 * Não persiste no banco e não substitui os tokens globais do tema.
 */
export const SALES_FUNNEL_STAGE_FILL = {
  [SALES_FUNNEL_STAGE_CODES.PROSPECCAO]: DATA_VISUALIZATION_PALETTE[0],
  [SALES_FUNNEL_STAGE_CODES.VIABILIDADE]: DATA_VISUALIZATION_PALETTE[1],
  [SALES_FUNNEL_STAGE_CODES.NEGOCIACAO]: DATA_VISUALIZATION_PALETTE[2],
  [SALES_FUNNEL_STAGE_CODES.CONTRATO]: DATA_VISUALIZATION_PALETTE[3],
  [SALES_FUNNEL_STAGE_CODES.AGENDAMENTO]: DATA_VISUALIZATION_PALETTE[4],
  [SALES_FUNNEL_STAGE_CODES.ATIVACAO]: DATA_VISUALIZATION_PALETTE[5],
  [SALES_FUNNEL_STAGE_CODES.SUCESSO]: DATA_VISUALIZATION_PALETTE[6],
} as const satisfies Record<SalesFunnelStageCode, (typeof DATA_VISUALIZATION_PALETTE)[number]>;

export type SalesFunnelStageSurface = {
  fill: (typeof SALES_FUNNEL_STAGE_FILL)[SalesFunnelStageCode];
  text: "#FFFFFF" | "#081C2F" | "#000000";
  stroke: (typeof SALES_FUNNEL_STAGE_FILL)[SalesFunnelStageCode];
};

const TEXT_ON_FILL = {
  [SALES_FUNNEL_STAGE_CODES.PROSPECCAO]: "#081C2F",
  [SALES_FUNNEL_STAGE_CODES.VIABILIDADE]: "#081C2F",
  [SALES_FUNNEL_STAGE_CODES.NEGOCIACAO]: "#000000",
  [SALES_FUNNEL_STAGE_CODES.CONTRATO]: "#000000",
  [SALES_FUNNEL_STAGE_CODES.AGENDAMENTO]: "#000000",
  [SALES_FUNNEL_STAGE_CODES.ATIVACAO]: "#FFFFFF",
  [SALES_FUNNEL_STAGE_CODES.SUCESSO]: "#FFFFFF",
} as const satisfies Record<SalesFunnelStageCode, SalesFunnelStageSurface["text"]>;

function surfaceFor(stageCode: SalesFunnelStageCode): SalesFunnelStageSurface {
  const fill = SALES_FUNNEL_STAGE_FILL[stageCode];
  return { fill, text: TEXT_ON_FILL[stageCode], stroke: fill };
}

export function salesFunnelStageSurface(
  code: string | null | undefined,
  canonicalName?: string | null,
): SalesFunnelStageSurface | null {
  if (code && code in SALES_FUNNEL_STAGE_FILL) {
    return surfaceFor(code as SalesFunnelStageCode);
  }
  if (canonicalName) {
    const match = SALES_FUNNEL_STAGES.find((stage) => stage.name === canonicalName);
    if (match) return surfaceFor(match.code);
  }
  return null;
}

/** Hexadecimal da etapa para borda do cartão, linha da coluna ou preenchimento da faixa. */
export function salesFunnelStageAccent(
  code?: string | null,
  canonicalName?: string | null,
): SalesFunnelStageSurface["stroke"] | null {
  return salesFunnelStageSurface(code, canonicalName)?.stroke ?? null;
}

export function salesFunnelStageTones(
  code?: string | null,
  canonicalName?: string | null,
): DataVizTones | null {
  const fill = salesFunnelStageAccent(code, canonicalName);
  return fill ? dataVizTones(fill) : null;
}
