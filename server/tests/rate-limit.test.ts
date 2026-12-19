import assert from "node:assert/strict";
import { test } from "node:test";
import { createAttemptLimiter } from "../auth/rate-limit.ts";

test("reabre a janela de tentativas após 15 minutos", () => {
  let now = 1000;
  const attempt = createAttemptLimiter(() => now);
  for (let count = 0; count < 10; count++) {
    assert.equal(attempt("127.0.0.1", "teste@example.org"), 0);
  }
  now += 14 * 60_000;
  assert.equal(attempt("127.0.0.1", "teste@example.org"), 60);
  now += 60_000;
  assert.equal(attempt("127.0.0.1", "teste@example.org"), 0);
});
