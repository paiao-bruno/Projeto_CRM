export const BILLING_COLLECTION_STAGE_CODES = {
  D2_BEFORE_DUE: "D2_BEFORE_DUE",
  D2_AFTER_ON_TIME: "D2_AFTER_ON_TIME",
  D5_AFTER_OVERDUE: "D5_AFTER_OVERDUE",
  D10_AFTER_OVERDUE: "D10_AFTER_OVERDUE",
  D15_AFTER_OVERDUE: "D15_AFTER_OVERDUE",
} as const;

export type BillingCollectionStageCode =
  (typeof BILLING_COLLECTION_STAGE_CODES)[keyof typeof BILLING_COLLECTION_STAGE_CODES];

export const BILLING_COLLECTION_STAGES: ReadonlyArray<{
  code: BillingCollectionStageCode;
  name: string;
  position: number;
  color: string;
  description: string;
}> = [
  {
    code: BILLING_COLLECTION_STAGE_CODES.D2_BEFORE_DUE,
    name: "2 dias antes do vencimento",
    position: 1,
    color: "#E11D48",
    description: "Lembrete via SMS.",
  },
  {
    code: BILLING_COLLECTION_STAGE_CODES.D2_AFTER_ON_TIME,
    name: "2 dias após pagamento no prazo",
    position: 2,
    color: "#DB2777",
    description: "Envio de SMS de agradecimento.",
  },
  {
    code: BILLING_COLLECTION_STAGE_CODES.D5_AFTER_OVERDUE,
    name: "5 dias após fatura vencida",
    position: 3,
    color: "#EAB308",
    description: "Aviso por e-mail de não identificação de pagamento.",
  },
  {
    code: BILLING_COLLECTION_STAGE_CODES.D10_AFTER_OVERDUE,
    name: "10 dias após fatura vencida",
    position: 4,
    color: "#84CC16",
    description: "Aviso por e-mail de não identificação de pagamento.",
  },
  {
    code: BILLING_COLLECTION_STAGE_CODES.D15_AFTER_OVERDUE,
    name: "15 dias após fatura vencida",
    position: 5,
    color: "#A3E635",
    description: "Contato telefônico para iniciar negociação.",
  },
];

export function billingStageMeta(code?: string | null, name?: string | null) {
  return (
    BILLING_COLLECTION_STAGES.find((stage) => stage.code === code) ??
    BILLING_COLLECTION_STAGES.find((stage) => stage.name === name) ??
    null
  );
}
