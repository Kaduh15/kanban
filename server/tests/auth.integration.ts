import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test } from "node:test";
import Fastify from "fastify";
import { registerAuth } from "../auth/routes.ts";
import { createDatabase } from "../database.ts";

const origin = "http://localhost:5173";
const password = "  uma senha válida e longa  ";

test("cadastro, login, sessões isoladas, renovação e revogação", async (context) => {
  const pool = createDatabase();
  const app = Fastify();
  const email = `${randomUUID()}@example.org`;
  context.after(async () => {
    await app.close();
    try {
      await pool.query("DELETE FROM sessions USING users WHERE user_id = users.id AND email = $1", [
        email,
      ]);
      await pool.query("DELETE FROM users WHERE email = $1", [email]);
    } finally {
      await pool.end();
    }
  });
  await registerAuth(app, pool, origin);

  const post = (route: string, payload: object, cookie?: string) =>
    app.inject({
      method: "POST",
      url: `/api/auth/${route}`,
      headers: cookie ? { origin, cookie } : { origin },
      payload,
    });
  const session = (cookie?: string) =>
    app.inject({ url: "/api/auth/session", headers: cookie ? { cookie } : {} });
  const register = (value: string) =>
    post("register", { name: " Teste ", email: ` ${email.toUpperCase()} `, password: value });

  for (const invalid of ["🚀".repeat(14), "🚀".repeat(129)]) {
    const response = await register(invalid);
    assert.equal(response.statusCode, 400);
    assert.equal(response.json().error.field, "password");
  }
  const concurrent = await Promise.all([register(password), register(password)]);
  assert.deepEqual(concurrent.map((response) => response.statusCode).sort(), [201, 409]);
  const registered = concurrent.find((response) => response.statusCode === 201);
  assert.ok(registered);
  assert.equal(
    concurrent.find((response) => response.statusCode === 409)?.json().error.code,
    "EMAIL_IN_USE",
  );
  const { user } = registered.json();
  assert.deepEqual(user, { id: user.id, name: "Teste", email, theme: null });
  const firstCookie = String(registered.headers["set-cookie"]);
  assert.match(
    firstCookie,
    /^kanban_session=[A-Za-z0-9_-]{43}; Max-Age=31536000; Path=\/; HttpOnly; SameSite=Lax$/,
  );
  const firstToken = firstCookie.split(";")[0];
  const persisted = await pool.query("SELECT token_hash FROM sessions WHERE user_id = $1", [
    user.id,
  ]);
  assert.equal(persisted.rowCount, 1);
  assert.match(persisted.rows[0].token_hash, /^[a-f0-9]{64}$/);
  assert.ok(!firstToken.includes(persisted.rows[0].token_hash));

  const wrong = await post("login", { email, password: password.trim() });
  const absent = await post("login", { email: "absent@example.org", password });
  assert.equal(wrong.statusCode, 401);
  assert.deepEqual(wrong.json(), absent.json());

  const login = await post("login", { email: email.toUpperCase(), password });
  assert.equal(login.statusCode, 200);
  const secondToken = String(login.headers["set-cookie"]).split(";")[0];
  assert.notEqual(firstToken, secondToken);
  assert.equal((await session()).statusCode, 401);
  const renewed = await session(firstToken);
  assert.deepEqual(renewed.json(), { user });
  assert.equal(renewed.headers["set-cookie"], firstCookie);
  assert.equal(renewed.headers["cache-control"], "no-store");

  const denied = await app.inject({
    method: "POST",
    url: "/api/auth/logout",
    headers: { origin: "http://127.0.0.1:5173", cookie: firstToken },
    payload: {},
  });
  assert.equal(denied.statusCode, 403);
  assert.equal((await session(firstToken)).statusCode, 200);
  const nonJson = await app.inject({
    method: "POST",
    url: "/api/auth/logout",
    headers: { origin, "content-type": "text/plain", cookie: firstToken },
    payload: "{}",
  });
  assert.equal(nonJson.statusCode, 400);

  const logout = await post("logout", {}, firstToken);
  assert.equal(logout.statusCode, 204);
  assert.match(String(logout.headers["set-cookie"]), /Max-Age=0/);
  assert.equal((await post("logout", {}, firstToken)).statusCode, 204);
  assert.equal((await session(firstToken)).statusCode, 401);
  assert.equal((await session(secondToken)).statusCode, 200);
});

test("limite compartilhado entre cadastro e login e cookie em HTTPS", async (context) => {
  const pool = createDatabase();
  const app = Fastify();
  const secureOrigin = "https://localhost:5173";
  context.after(async () => {
    await app.close();
    await pool.end();
  });
  await registerAuth(app, pool, secureOrigin);
  const post = (route: string, payload: object, remoteAddress?: string) =>
    app.inject({
      method: "POST",
      url: `/api/auth/${route}`,
      headers: { origin: secureOrigin },
      payload,
      remoteAddress,
    });
  const email = "limit@example.org";
  for (let attempt = 0; attempt < 10; attempt++) {
    assert.equal((await post("register", { email })).statusCode, 400);
  }
  const limited = await post("login", { email, password }, "127.0.0.2");
  assert.equal(limited.statusCode, 429);
  assert.ok(Number(limited.headers["retry-after"]) > 0);

  for (let attempt = 0; attempt < 20; attempt++) {
    assert.equal((await post("register", { email: `ip${attempt}@example.org` })).statusCode, 400);
  }
  assert.equal((await post("login", { email: "new@example.org", password })).statusCode, 429);
  const logout = await post("logout", {});
  assert.equal(logout.statusCode, 204);
  assert.match(String(logout.headers["set-cookie"]), /; Secure$/);
});

test("aceita os limites de 15 e 128 pontos de código Unicode", async (context) => {
  const pool = createDatabase();
  const app = Fastify();
  const emails = [`${randomUUID()}@example.org`, `${randomUUID()}@example.org`];
  context.after(async () => {
    await app.close();
    try {
      await pool.query(
        "DELETE FROM sessions USING users WHERE user_id = users.id AND email = ANY($1)",
        [emails],
      );
      await pool.query("DELETE FROM users WHERE email = ANY($1)", [emails]);
    } finally {
      await pool.end();
    }
  });
  await registerAuth(app, pool, origin);
  for (const [index, length] of [15, 128].entries()) {
    const response = await app.inject({
      method: "POST",
      url: "/api/auth/register",
      headers: { origin },
      payload: { name: "Teste", email: emails[index], password: "🚀".repeat(length) },
    });
    assert.equal(response.statusCode, 201);
  }
});
