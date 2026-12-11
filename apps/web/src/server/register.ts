import { hash } from "bcryptjs";
import { Prisma, type PrismaClient } from "@prisma/client";
import { HttpError } from "./http";
import { getPrisma } from "./prisma";
import { validateNewPassword } from "./auth";

export const REGISTER_PENDING_MESSAGE =
  "Sua solicitação foi recebida. Siga as orientações para concluir seu acesso.";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const RATE_WINDOW_MS = 10 * 60 * 1000;
const RATE_MAX = 8;
const attemptsByIp = new Map<string, number[]>();

export function resetRegisterRateLimitForTests() {
  attemptsByIp.clear();
}

function enforceRateLimit(ip: string) {
  const now = Date.now();
  const recent = (attemptsByIp.get(ip) ?? []).filter((at) => now - at < RATE_WINDOW_MS);
  if (recent.length >= RATE_MAX) {
    throw new HttpError(429, "Não foi possível concluir o cadastro. Tente novamente.");
  }
  recent.push(now);
  attemptsByIp.set(ip, recent);
}

export function normalizeRegisterEmail(email: unknown): string {
  return typeof email === "string" ? email.trim().toLowerCase() : "";
}

function displayNameFromEmail(email: string): string {
  const local = email.split("@")[0] ?? "";
  const cleaned = local.replace(/[^\p{L}\p{N}._-]+/gu, " ").trim();
  return (cleaned || "Conta").slice(0, 80);
}

export async function registerPendingAccount(
  body: Record<string, unknown>,
  meta: { ip?: string | null } = {},
  prisma: PrismaClient = getPrisma(),
) {
  enforceRateLimit(meta.ip?.trim() || "unknown");

  const email = normalizeRegisterEmail(body.email);
  if (!email) throw new HttpError(422, "Informe seu e-mail.");
  if (email.length > 254 || !EMAIL_PATTERN.test(email)) {
    throw new HttpError(422, "Informe um endereço de e-mail válido.");
  }

  if (body.acceptedTerms !== true) {
    throw new HttpError(422, "Aceite os Termos de Uso e a Política de Privacidade para continuar.");
  }

  if (typeof body.password !== "string" || body.password.length === 0) {
    throw new HttpError(422, "Informe uma senha.");
  }
  const password = validateNewPassword(body.password);

  if (typeof body.confirmPassword !== "string" || body.confirmPassword.length === 0) {
    throw new HttpError(422, "Confirme sua senha.");
  }
  if (body.confirmPassword !== password) {
    throw new HttpError(422, "As senhas informadas não coincidem.");
  }

  const existing = await prisma.user.findUnique({ where: { email }, select: { id: true } });
  if (existing) {
    return { ok: true, status: "pending" as const, message: REGISTER_PENDING_MESSAGE };
  }

  try {
    await prisma.user.create({
      data: {
        email,
        name: displayNameFromEmail(email),
        passwordHash: await hash(password, 10),
        status: "INVITED",
      },
    });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      return { ok: true, status: "pending" as const, message: REGISTER_PENDING_MESSAGE };
    }
    throw error;
  }

  return { ok: true, status: "pending" as const, message: REGISTER_PENDING_MESSAGE };
}
