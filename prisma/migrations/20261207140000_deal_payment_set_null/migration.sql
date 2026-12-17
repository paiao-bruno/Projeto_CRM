-- Preserva confirmações de pagamento ao excluir a oportunidade do Funil.
-- Não gera estorno nem apaga Invoice/contrato. dealId passa a ser opcional.

ALTER TABLE "DealPaymentConfirmation" DROP CONSTRAINT "DealPaymentConfirmation_dealId_fkey";

ALTER TABLE "DealPaymentConfirmation" ALTER COLUMN "dealId" DROP NOT NULL;

ALTER TABLE "DealPaymentConfirmation" ADD CONSTRAINT "DealPaymentConfirmation_dealId_fkey" FOREIGN KEY ("dealId") REFERENCES "Deal"("id") ON DELETE SET NULL ON UPDATE CASCADE;
