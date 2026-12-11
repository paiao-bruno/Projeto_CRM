import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { HttpError } from "./http";
import {
  REGISTER_PENDING_MESSAGE,
  registerPendingAccount,
  resetRegisterRateLimitForTests,
} from "./register";

function mockPrisma(overrides: {
  existing?: { id: string } | null;
  create?: (args: { data: Record<string, unknown> }) => Promise<unknown>;
} = {}) {
  return {
    user: {
      findUnique: async () => overrides.existing ?? null,
      create: overrides.create ?? (async () => ({ id: "new" })),
    },
  } as never;
}

const valid = {
  email: "  nova@exemplo.local ",
  password: "SenhaSegura10",
  confirmPassword: "SenhaSegura10",
  acceptedTerms: true,
};

describe("cadastro público pendente", () => {
  it("rejeita e-mail, senha, confirmação e termos inválidos", async () => {
    resetRegisterRateLimitForTests();
    await assert.rejects(() => registerPendingAccount({ ...valid, email: "" }, { ip: "1" }, mockPrisma()), (err: unknown) => {
      assert.ok(err instanceof HttpError);
      assert.equal(err.status, 422);
      assert.match(err.message, /Informe seu e-mail/);
      return true;
    });
    resetRegisterRateLimitForTests();
    await assert.rejects(() => registerPendingAccount({ ...valid, email: "nao-email" }, { ip: "2" }, mockPrisma()), /válido/);
    resetRegisterRateLimitForTests();
    await assert.rejects(() => registerPendingAccount({ ...valid, password: "" }, { ip: "3" }, mockPrisma()), /Informe uma senha/);
    resetRegisterRateLimitForTests();
    await assert.rejects(() => registerPendingAccount({ ...valid, password: "curta1" }, { ip: "4" }, mockPrisma()), /10 e 128/);
    resetRegisterRateLimitForTests();
    await assert.rejects(
      () => registerPendingAccount({ ...valid, confirmPassword: "OutraSenha10" }, { ip: "5" }, mockPrisma()),
      /não coincidem/,
    );
    resetRegisterRateLimitForTests();
    await assert.rejects(
      () => registerPendingAccount({ ...valid, acceptedTerms: false }, { ip: "6" }, mockPrisma()),
      /Termos de Uso/,
    );
  });

  it("não associa tenant e trata e-mail já cadastrado sem enumerar", async () => {
    resetRegisterRateLimitForTests();
    const created: unknown[] = [];
    const createdResult = await registerPendingAccount(valid, { ip: "10.0.0.1" }, mockPrisma({
      create: async (args: { data: Record<string, unknown> }) => {
        created.push(args.data);
        return { id: "n1" };
      },
    }));
    assert.equal(createdResult.status, "pending");
    assert.equal(createdResult.message, REGISTER_PENDING_MESSAGE);
    assert.equal(created.length, 1);
    const payload = created[0] as Record<string, unknown>;
    assert.equal(payload.email, "nova@exemplo.local");
    assert.equal(payload.status, "INVITED");
    assert.equal(typeof payload.passwordHash, "string");
    assert.notEqual(payload.passwordHash, valid.password);
    assert.equal("tenantId" in payload, false);

    resetRegisterRateLimitForTests();
    let createCalls = 0;
    const duplicate = await registerPendingAccount(valid, { ip: "10.0.0.2" }, mockPrisma({
      existing: { id: "u1" },
      create: async () => {
        createCalls += 1;
        return { id: "nope" };
      },
    }));
    assert.equal(duplicate.message, REGISTER_PENDING_MESSAGE);
    assert.equal(createCalls, 0);
  });
});
