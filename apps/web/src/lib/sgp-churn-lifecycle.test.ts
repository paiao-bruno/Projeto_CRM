import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  allSgpCandidatesDenied,
  canPublishSnapshot,
  claimRunningDecision,
  churnJobDecision,
  churnPollIntervalMs,
  displayCancellations,
  extraTickDue,
  isChurnRealtimeEvent,
  isFreshSnapshot,
  isSecretMask,
  latestDate,
  lifecycleFromState,
  nextChurnAttemptAt,
  preferFresherPayload,
  rankSgpChurnCandidates,
  shouldPollChurnLifecycle,
  shouldReapRunning,
  shouldSkipDeniedAuth,
  snapshotOwnerPid,
} from "./sgp-churn-lifecycle";
import { assertSgpClientesPayload } from "./sgp-list-payload";

describe("ciclo automático de cancelamentos", () => {
  it("máscara nunca é token e snapshot fresco respeita a janela", () => {
    assert.equal(isSecretMask("••••••"), true);
    assert.equal(isSecretMask(""), false);
    assert.equal(isSecretMask("token-real"), false);
    const now = new Date("2026-11-24T13:00:00.000Z");
    assert.equal(isFreshSnapshot(new Date("2026-11-24T12:56:00.000Z"), now, 5 * 60 * 1000), true);
    assert.equal(isFreshSnapshot(new Date("2026-11-24T12:50:00.000Z"), now, 5 * 60 * 1000), false);
  });

  it("job antigo ou de outro host não publica", () => {
    assert.equal(canPublishSnapshot(1, 2, "a.example", "a.example"), false);
    assert.equal(canPublishSnapshot(2, 2, "old.example", "new.example"), false);
    assert.equal(canPublishSnapshot(2, 2, "a.example", "a.example"), true);
  });

  it("autenticação recusada não vira zero", () => {
    assert.equal(displayCancellations(false, 0), null);
    assert.equal(displayCancellations(true, 0), 0);
    assert.equal(lifecycleFromState({ configured: true, authDenied: true, running: false, hasComplete: false, fresh: false }), "auth_denied");
    assert.equal(lifecycleFromState({ configured: true, authDenied: true, running: true, hasComplete: false, fresh: false }), "syncing");
    assert.equal(lifecycleFromState({ configured: false, decryptFailed: true, authDenied: false, running: false, hasComplete: false, fresh: false }), "decrypt_failed");
  });

  it("não pula a integração original só porque a dedicada foi recusada", () => {
    const older = new Date("2026-01-01T00:00:00.000Z");
    const newer = new Date("2026-11-24T00:00:00.000Z");
    const ranked = rankSgpChurnCandidates([
      { id: "dedicated", authState: "denied", dedicated: true, updatedAt: newer },
      { id: "original", authState: "", dedicated: false, updatedAt: older },
    ]);
    assert.equal(ranked[0].id, "original");
    assert.equal(
      rankSgpChurnCandidates([
        { id: "dedicated", authState: "", dedicated: true, updatedAt: newer },
        { id: "original", authState: "", dedicated: false, updatedAt: older },
      ])[0].id,
      "dedicated",
    );
    assert.equal(allSgpCandidatesDenied(ranked), false);
    assert.equal(
      allSgpCandidatesDenied([
        { authState: "denied" },
        { authState: "denied" },
      ]),
      true,
    );
  });

  it("a aba recarrega sozinha e ignora payload mais antigo", () => {
    assert.equal(shouldPollChurnLifecycle("syncing"), true);
    assert.equal(shouldPollChurnLifecycle("needs_config"), true);
    assert.equal(churnPollIntervalMs("syncing"), 5_000);
    assert.equal(churnPollIntervalMs("ready"), 60_000);
    const now = new Date("2026-11-25T13:00:00.000Z");
    assert.deepEqual(
      nextChurnAttemptAt({
        lifecycle: "ready",
        lastSuccessAt: new Date("2026-11-25T12:55:00.000Z"),
        lastAttemptAt: new Date("2026-11-25T12:55:00.000Z"),
        now,
        refreshMs: 5 * 60 * 1000,
      }),
      { at: "2026-11-25T13:00:00.000Z", delayed: false, blocked: false },
    );
    assert.equal(nextChurnAttemptAt({ lifecycle: "auth_denied", lastSuccessAt: null, lastAttemptAt: now, now }).at, null);
    assert.equal(nextChurnAttemptAt({ lifecycle: "auth_denied", lastSuccessAt: null, lastAttemptAt: now, now }).blocked, true);
    const deniedAt = new Date("2026-11-25T12:50:00.000Z");
    assert.equal(
      shouldSkipDeniedAuth({
        force: false,
        allDenied: true,
        retriedThisProcess: false,
        lastAuthDeniedAt: deniedAt,
        now,
        cooldownMs: 15 * 60 * 1000,
      }),
      false,
    );
    assert.equal(
      shouldSkipDeniedAuth({
        force: false,
        allDenied: true,
        retriedThisProcess: true,
        lastAuthDeniedAt: deniedAt,
        now,
        cooldownMs: 15 * 60 * 1000,
      }),
      true,
    );
    assert.equal(
      shouldSkipDeniedAuth({
        force: true,
        allDenied: true,
        retriedThisProcess: true,
        lastAuthDeniedAt: deniedAt,
        now,
        cooldownMs: 15 * 60 * 1000,
      }),
      false,
    );
    assert.equal(preferFresherPayload({ generatedAt: "2026-11-25T13:00:01.000Z" }, { generatedAt: "2026-11-25T13:00:00.000Z" }).generatedAt, "2026-11-25T13:00:01.000Z");
    assert.equal(isChurnRealtimeEvent("sgp.churn.updated"), true);
    assert.equal(isChurnRealtimeEvent("message.created"), false);
    const failed = new Date("2026-11-26T13:09:10.000Z");
    const success = new Date("2026-11-26T13:32:03.000Z");
    assert.equal(latestDate(failed, success)?.toISOString(), success.toISOString());
    assert.equal(extraTickDue(0, Date.parse("2026-11-26T13:00:00.000Z"), 60_000), true);
    assert.equal(churnJobDecision({ force: false, hasFreshComplete: true, skipDeniedAuth: false, coolingFailed: false }), "fresh");
    assert.equal(churnJobDecision({ force: false, hasFreshComplete: false, skipDeniedAuth: false, coolingFailed: false }), "start");
    assert.equal(snapshotOwnerPid({ ownerPid: 14324 }), 14324);
    assert.equal(snapshotOwnerPid({ ownerPid: "x" }), null);
    const lockNow = new Date("2026-12-01T18:00:00.000Z");
    assert.equal(
      shouldReapRunning({
        startedAt: new Date("2026-12-01T17:59:00.000Z"),
        now: lockNow,
        ownerPid: 99,
        processAlive: () => true,
      }),
      false,
    );
    assert.equal(
      shouldReapRunning({
        startedAt: new Date("2026-12-01T17:59:00.000Z"),
        now: lockNow,
        ownerPid: 99,
        processAlive: () => false,
      }),
      true,
    );
    assert.equal(claimRunningDecision(true, false), "busy");
    assert.equal(claimRunningDecision(true, true), "reap_then_create");
    assert.equal(claimRunningDecision(false, false), "create");
    assert.equal(
      nextChurnAttemptAt({
        lifecycle: "stale",
        lastSuccessAt: new Date("2026-11-25T12:00:00.000Z"),
        lastAttemptAt: failed,
        now,
        refreshMs: 5 * 60 * 1000,
      }).delayed,
      true,
    );
  });

  it("HTTP 200 com erro de negócio não é sucesso", () => {
    assert.throws(() => assertSgpClientesPayload({ erro: "Token inválido" }), /auth_payload/);
    assert.throws(() => assertSgpClientesPayload({ erro: "[contrato_status]: deve ser uma string de inteiros" }), /invalid_payload/);
    assert.throws(() => assertSgpClientesPayload({}), /invalid_payload/);
    assert.doesNotThrow(() => assertSgpClientesPayload({ paginacao: { total: 0 }, clientes: [] }));
  });
});
