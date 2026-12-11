"use client";

import Link from "next/link";
import { FormEvent, useId, useState } from "react";
import {
  ArrowLeft,
  BarChart3,
  Eye,
  EyeOff,
  Headphones,
  Layers,
  Loader2,
  Lock,
  Mail,
} from "lucide-react";
import { BRAND } from "@/lib/brand";
import { api } from "@/lib/api";
import { cn } from "@/lib/utils";

function PasswordField({
  id,
  label,
  placeholder,
  value,
  onChange,
  error,
  autoComplete,
}: {
  id: string;
  label: string;
  placeholder: string;
  value: string;
  onChange: (value: string) => void;
  error?: string;
  autoComplete: string;
}) {
  const [visible, setVisible] = useState(false);
  return (
    <div className="space-y-2">
      <label htmlFor={id} className="text-sm font-medium text-slate-200">
        {label}
      </label>
      <div className="relative">
        <Lock className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-500" size={18} />
        <input
          id={id}
          type={visible ? "text" : "password"}
          autoComplete={autoComplete}
          placeholder={placeholder}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? `${id}-error` : undefined}
          className="h-[52px] w-full rounded-xl border border-slate-700 bg-[var(--vx-input)] py-0 pl-11 pr-12 text-sm vx-readable-on-navy outline-none placeholder:text-slate-500 focus:border-[var(--vx-primary)] focus:ring-2 focus:ring-[color:var(--vx-primary)]/20"
        />
        <button
          type="button"
          className="absolute right-3 top-1/2 -translate-y-1/2 rounded p-1 text-slate-400 hover:text-white"
          aria-label={visible ? `Ocultar ${label.toLowerCase()}` : `Exibir ${label.toLowerCase()}`}
          aria-pressed={visible}
          onClick={() => setVisible((open) => !open)}
        >
          {visible ? <EyeOff size={18} /> : <Eye size={18} />}
        </button>
      </div>
      {error ? (
        <p id={`${id}-error`} role="alert" className="text-xs text-red-300">
          {error}
        </p>
      ) : null}
    </div>
  );
}

const FEATURES = [
  {
    icon: BarChart3,
    title: "CRM e Funil de Vendas",
    text: "Acompanhe oportunidades do primeiro contato ao sucesso.",
  },
  {
    icon: Headphones,
    title: "Atendimento e Operação",
    text: "Organize demandas, clientes e sua equipe.",
  },
  {
    icon: Layers,
    title: "Automação e Campanhas",
    text: "Gere mais resultados com processos e ações integradas.",
  },
] as const;

export default function RegisterPage() {
  const emailId = useId();
  const termsId = useId();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState("");
  const [success, setSuccess] = useState("");
  const [loading, setLoading] = useState(false);

  function validateClient() {
    const next: Record<string, string> = {};
    const trimmed = email.trim();
    if (!trimmed) next.email = "Informe seu e-mail.";
    else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) next.email = "Informe um endereço de e-mail válido.";
    if (!password) next.password = "Informe uma senha.";
    else if (password.length < 10 || password.length > 128 || !/[A-Za-z]/.test(password) || !/\d/.test(password)) {
      next.password = "A senha não atende aos requisitos de segurança.";
    }
    if (!confirmPassword) next.confirmPassword = "Confirme sua senha.";
    else if (confirmPassword !== password) next.confirmPassword = "As senhas informadas não coincidem.";
    if (!acceptedTerms) next.terms = "Aceite os Termos de Uso e a Política de Privacidade para continuar.";
    return next;
  }

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError("");
    setSuccess("");
    const next = validateClient();
    setFieldErrors(next);
    if (Object.keys(next).length > 0) return;
    setLoading(true);
    try {
      const response = await api.post<{ message?: string }>(
        "/auth/register",
        {
          email: email.trim(),
          password,
          confirmPassword,
          acceptedTerms: true,
        },
        null,
      );
      setSuccess(response.message ?? "Sua solicitação foi recebida. Siga as orientações para concluir seu acesso.");
      setPassword("");
      setConfirmPassword("");
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Não foi possível concluir o cadastro. Tente novamente.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="relative min-h-screen overflow-hidden text-[var(--vx-text)]" style={{ background: "var(--vx-page)" }}>
      <div
        className="pointer-events-none absolute inset-0"
        aria-hidden
        style={{
          background:
            "radial-gradient(80% 50% at 15% 100%, rgba(212,175,55,0.16), transparent 55%), radial-gradient(50% 40% at 80% 0%, rgba(36,59,83,0.7), transparent 60%)",
        }}
      />
      <svg
        className="pointer-events-none absolute bottom-0 left-0 w-[min(720px,70vw)] opacity-90"
        viewBox="0 0 720 220"
        fill="none"
        aria-hidden
      >
        <path d="M0 140C120 80 180 40 300 70C420 100 480 160 720 90V220H0V140Z" fill="#102A43" />
        <path d="M0 170C160 110 240 150 360 130C500 105 580 40 720 80V220H0V170Z" fill="#0B2236" />
        <path d="M0 188C200 150 280 120 420 150C540 175 620 90 720 120" stroke="#D4AF37" strokeWidth="3" strokeOpacity="0.55" />
      </svg>

      <header className="relative z-10 flex items-center justify-between gap-4 px-6 py-6 lg:px-12">
        <div className="flex items-center gap-3">
          <span
            className="flex h-14 w-14 items-center justify-center rounded-2xl text-sm font-bold text-white"
            style={{ background: "var(--vx-primary)" }}
            aria-hidden
          >
            {BRAND.initial}
          </span>
          <div>
            <p className="text-[1.7rem] font-bold leading-none">Web+</p>
            <p className="mt-1 text-[15px] vx-muted">{BRAND.tagline}</p>
          </div>
        </div>
        <Link
          href="/login"
          className="inline-flex h-12 items-center gap-2 rounded-full border border-slate-500 bg-[#102A43] px-5 text-sm font-semibold text-white hover:bg-slate-800"
        >
          <ArrowLeft size={16} />
          Voltar para o site
        </Link>
      </header>

      <main className="relative z-10 mx-auto grid w-full max-w-[1320px] items-center gap-10 px-6 pb-16 pt-4 lg:grid-cols-[minmax(0,0.92fr)_minmax(0,1.08fr)] lg:px-12 lg:pb-24">
        <section className="max-w-xl">
          <p className="inline-flex rounded-full border border-[var(--vx-primary)] px-3 py-1 text-sm font-semibold text-[var(--vx-primary)]">
            Web+ / Vértice
          </p>
          <h1 className="mt-6 text-4xl font-bold leading-tight tracking-tight lg:text-[2.75rem]">
            Gestão comercial,
            <br />
            clientes e automação
            <br />
            <span className="text-[var(--vx-primary)]">em um só lugar.</span>
          </h1>
          <p className="mt-5 max-w-lg text-base leading-relaxed text-slate-300">
            Crie sua conta no Web+ e tenha acesso ao CRM, funil de vendas, campanhas, contratos,
            atendimentos e muito mais.
          </p>
          <ul className="mt-8 space-y-5">
            {FEATURES.map((item) => {
              const Icon = item.icon;
              return (
                <li key={item.title} className="flex items-start gap-4">
                  <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl border border-slate-700 bg-slate-950/50 text-[var(--vx-primary)] shadow-lg shadow-black/20">
                    <Icon size={22} />
                  </span>
                  <div>
                    <p className="font-semibold text-white">{item.title}</p>
                    <p className="mt-0.5 text-sm text-slate-400">{item.text}</p>
                  </div>
                </li>
              );
            })}
          </ul>
        </section>

        <section className="rounded-[20px] border border-slate-700 bg-[color:var(--vx-surface)]/95 p-8 shadow-2xl shadow-black/30 sm:p-12">
          <h2 className="text-[2.5rem] font-bold leading-none text-white">Criar conta</h2>
          <p className="mt-3 max-w-md text-sm leading-relaxed text-slate-400">
            Comece agora a usar o Web+ e transforme a gestão da sua operação.
          </p>

          {success ? (
            <p className="mt-8 rounded-xl border border-slate-700 bg-slate-950/40 px-4 py-3 text-sm text-slate-200" role="status">
              {success}
            </p>
          ) : (
            <form className="mt-8 space-y-5" onSubmit={(event) => void onSubmit(event)} noValidate>
              <div className="space-y-2">
                <label htmlFor={emailId} className="text-sm font-medium text-slate-200">
                  E-mail
                </label>
                <div className="relative">
                  <Mail className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-500" size={18} />
                  <input
                    id={emailId}
                    type="email"
                    autoComplete="email"
                    inputMode="email"
                    placeholder="Digite seu e-mail"
                    value={email}
                    onChange={(event) => setEmail(event.target.value)}
                    aria-invalid={Boolean(fieldErrors.email)}
                    aria-describedby={fieldErrors.email ? `${emailId}-error` : undefined}
                    className="h-[52px] w-full rounded-xl border border-slate-700 bg-[var(--vx-input)] py-0 pl-11 pr-3 text-sm vx-readable-on-navy outline-none placeholder:text-slate-500 focus:border-[var(--vx-primary)] focus:ring-2 focus:ring-[color:var(--vx-primary)]/20"
                  />
                </div>
                {fieldErrors.email ? (
                  <p id={`${emailId}-error`} role="alert" className="text-xs text-red-300">
                    {fieldErrors.email}
                  </p>
                ) : null}
              </div>

              <PasswordField
                id="register-password"
                label="Senha"
                placeholder="Digite sua senha"
                autoComplete="new-password"
                value={password}
                onChange={setPassword}
                error={fieldErrors.password}
              />
              <PasswordField
                id="register-confirm"
                label="Confirmar senha"
                placeholder="Confirme sua senha"
                autoComplete="new-password"
                value={confirmPassword}
                onChange={setConfirmPassword}
                error={fieldErrors.confirmPassword}
              />

              <div className="space-y-2">
                <label htmlFor={termsId} className="flex items-start gap-3 text-sm text-slate-300">
                  <input
                    id={termsId}
                    type="checkbox"
                    checked={acceptedTerms}
                    onChange={(event) => setAcceptedTerms(event.target.checked)}
                    className="mt-1 h-4 w-4 shrink-0 accent-[var(--vx-primary)]"
                  />
                  <span>
                    Li e concordo com os{" "}
                    <Link href="/legal/termos" className="font-semibold text-[var(--vx-primary)] underline-offset-2 hover:underline">
                      Termos de Uso
                    </Link>{" "}
                    e a{" "}
                    <Link href="/legal/privacidade" className="font-semibold text-[var(--vx-primary)] underline-offset-2 hover:underline">
                      Política de Privacidade
                    </Link>
                    .
                  </span>
                </label>
                {fieldErrors.terms ? (
                  <p role="alert" className="text-xs text-red-300">
                    {fieldErrors.terms}
                  </p>
                ) : null}
              </div>

              {formError ? (
                <p role="alert" className="rounded-xl border border-red-500/30 bg-red-500/10 px-3 py-2 text-sm text-red-300">
                  {formError}
                </p>
              ) : null}

              <button
                type="submit"
                disabled={loading}
                className={cn(
                  "flex h-16 w-full items-center justify-center gap-2 rounded-2xl text-base font-bold",
                  "bg-[var(--vx-primary)] text-[var(--vx-on-primary)] hover:bg-[var(--vx-primary-hover)] disabled:opacity-60",
                )}
              >
                {loading ? <Loader2 className="animate-spin" size={20} /> : null}
                {loading ? "Criando sua conta..." : "Criar conta"}
              </button>
            </form>
          )}

          <p className="mt-6 text-center text-sm text-slate-400">
            Já tem uma conta?{" "}
            <Link href="/login" className="font-semibold text-[var(--vx-primary)] underline">
              Entrar
            </Link>
          </p>
        </section>
      </main>
    </div>
  );
}
