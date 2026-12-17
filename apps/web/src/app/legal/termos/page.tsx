import Link from "next/link";
import { AuthLayout } from "@/components/auth-layout";

export default function TermosPage() {
  return (
    <AuthLayout title="Termos de Uso" subtitle="Documento oficial ainda não publicado.">
      <div className="space-y-4 text-sm leading-relaxed vx-muted">
        <p>
          Os Termos de Uso da Web+ ainda não possuem uma versão jurídica aprovada neste ambiente.
          Esta página não substitui um contrato e não autoriza, por si só, o tratamento amplo de
          dados ou comunicações de marketing.
        </p>
        <p>
          O cadastro público registra apenas uma solicitação pendente. O acesso aos módulos do CRM
          continua sujeito a convite ou aprovação de um administrador da organização, sem associação
          automática à operação existente.
        </p>
        <p>
          <Link href="/register" className="underline" style={{ color: "var(--vx-primary)" }}>
            Voltar ao cadastro
          </Link>
        </p>
      </div>
    </AuthLayout>
  );
}
