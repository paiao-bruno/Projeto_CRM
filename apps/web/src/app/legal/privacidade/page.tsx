import Link from "next/link";
import { AuthLayout } from "@/components/auth-layout";

export default function PrivacidadePage() {
  return (
    <AuthLayout title="Política de Privacidade" subtitle="Documento oficial ainda não publicado.">
      <div className="space-y-4 text-sm leading-relaxed vx-muted">
        <p>
          A Política de Privacidade da Web+ ainda não possui uma versão jurídica aprovada neste
          ambiente. Esta página não é um aviso oficial de tratamento de dados.
        </p>
        <p>
          Enquanto o documento não for publicado, o cadastro público não concede acesso a clientes,
          contratos, campanhas ou demais módulos. Os dados do formulário limitam-se a e-mail e ao
          hash da senha, para uma conta pendente sem organização.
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
