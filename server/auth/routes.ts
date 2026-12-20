import { randomUUID } from "node:crypto";
import { argon2id, hash, verify } from "argon2";
import type { FastifyInstance, FastifyReply } from "fastify";
import type { Pool, QueryResultRow } from "pg";
import { createAttemptLimiter } from "./rate-limit.ts";
import { newToken, readToken, sessionCookie, tokenHash } from "./session.ts";

type User = { id: string; name: string; email: string; theme: "light" | "dark" | null };
type Credentials = User & { password_hash: string };

const hashOptions = { type: argon2id, memoryCost: 19 * 1024, timeCost: 2, parallelism: 1 } as const;
const emailFormat = /^[^\s@]+@[^\s@]+\.[^\s@]+$/u;

function fail(reply: FastifyReply, status: number, code: string, message: string, field?: string) {
  return reply.code(status).send({ error: { code, message, field } });
}

function bodyFields(body: unknown): Record<string, unknown> {
  return body && typeof body === "object" && !Array.isArray(body)
    ? (body as Record<string, unknown>)
    : {};
}

function normalizeEmail(value: unknown) {
  return typeof value === "string" ? value.trim().toLowerCase() : "";
}

function validPassword(value: unknown): value is string {
  if (typeof value !== "string" || value.length > 256) return false;
  const length = [...value].length;
  return length >= 15 && length <= 128 && value.isWellFormed();
}

function databaseErrorCode(error: unknown) {
  return error && typeof error === "object" && "code" in error ? error.code : undefined;
}

export async function registerAuth(app: FastifyInstance, db: Pool, origin: string) {
  const url = new URL(origin);
  const secure = url.protocol === "https:";
  if (
    url.origin !== origin ||
    (!secure && (url.protocol !== "http:" || url.hostname !== "localhost"))
  ) {
    throw new Error("AUTH_ORIGIN deve ser uma origem HTTPS ou HTTP em localhost.");
  }

  const dummyHash = await hash(newToken(), hashOptions);
  const limit = createAttemptLimiter();

  const query = <Row extends QueryResultRow = QueryResultRow>(sql: string, values: unknown[]) =>
    db.query<Row>(sql, values).catch((error: unknown) => {
      if (
        databaseErrorCode(error) === "23505" &&
        (error as { constraint?: string }).constraint === "users_email_key"
      ) {
        throw new Error("EMAIL_IN_USE");
      }
      throw new Error("UNAVAILABLE");
    });

  await app.register(
    async (auth) => {
      auth.addHook("onRequest", async (request, reply) => {
        reply.header("Cache-Control", "no-store");
        if (request.method === "POST" || request.method === "PUT") {
          if (request.headers.origin !== origin) {
            return fail(reply, 403, "ORIGIN_DENIED", "Origem não permitida.");
          }
          if (
            request.headers["content-type"]?.split(";")[0].trim().toLowerCase() !==
            "application/json"
          ) {
            return fail(reply, 400, "VALIDATION", "Envie um corpo JSON.");
          }
        }
      });

      auth.setErrorHandler((error, _request, reply) => {
        const message = error instanceof Error ? error.message : undefined;
        const status =
          error && typeof error === "object" && "statusCode" in error
            ? error.statusCode
            : undefined;
        if (message === "EMAIL_IN_USE") {
          return fail(reply, 409, "EMAIL_IN_USE", "Este e-mail já está em uso.", "email");
        }
        if (message === "UNAVAILABLE") {
          return fail(reply, 503, "UNAVAILABLE", "Serviço indisponível.");
        }
        if (status === 400 || status === 413 || status === 415) {
          return fail(reply, 400, "VALIDATION", "Corpo JSON inválido.");
        }
        return fail(reply, 500, "INTERNAL", "Não foi possível concluir a solicitação.");
      });

      auth.post("/auth/register", { bodyLimit: 8192 }, async (request, reply) => {
        const { name, email: rawEmail, password } = bodyFields(request.body);
        const email = normalizeEmail(rawEmail);
        const trimmedName = typeof name === "string" ? name.trim() : "";
        const retryAfter = limit(request.ip, email);
        if (retryAfter) {
          return fail(
            reply.header("Retry-After", retryAfter),
            429,
            "RATE_LIMITED",
            "Tente novamente mais tarde.",
          );
        }
        if (!trimmedName || trimmedName.includes("\0") || !trimmedName.isWellFormed()) {
          return fail(reply, 400, "VALIDATION", "Informe seu nome.", "name");
        }
        if (
          email.length > 254 ||
          email.includes("\0") ||
          !email.isWellFormed() ||
          !emailFormat.test(email)
        ) {
          return fail(reply, 400, "VALIDATION", "Informe um e-mail válido.", "email");
        }
        if (!validPassword(password)) {
          return fail(
            reply,
            400,
            "VALIDATION",
            "Use uma senha de 15 a 128 caracteres.",
            "password",
          );
        }

        const token = newToken();
        const passwordHash = await hash(password, hashOptions);
        const result = await query<User>(
          `WITH account AS (
            INSERT INTO users (id, name, email, password_hash)
            VALUES ($1, $2, $3, $4) RETURNING id, name, email, theme
          ), session AS (
            INSERT INTO sessions (token_hash, user_id)
            SELECT $5, id FROM account
          )
          SELECT id, name, email, theme FROM account`,
          [randomUUID(), trimmedName, email, passwordHash, tokenHash(token)],
        );
        return reply
          .code(201)
          .header("Set-Cookie", sessionCookie(token, secure))
          .send({ user: result.rows[0] });
      });

      auth.post("/auth/login", { bodyLimit: 8192 }, async (request, reply) => {
        const { email: rawEmail, password } = bodyFields(request.body);
        const email = normalizeEmail(rawEmail);
        const retryAfter = limit(request.ip, email);
        if (retryAfter) {
          return fail(
            reply.header("Retry-After", retryAfter),
            429,
            "RATE_LIMITED",
            "Tente novamente mais tarde.",
          );
        }
        if (typeof rawEmail !== "string" || typeof password !== "string") {
          return fail(reply, 400, "VALIDATION", "Informe e-mail e senha.");
        }

        const result = await query<Credentials>(
          "SELECT id, name, email, theme, password_hash FROM users WHERE email = $1",
          [email.includes("\0") ? "" : email],
        );
        const account = result.rows[0];
        const accepted = validPassword(password);
        const matches = await verify(account?.password_hash ?? dummyHash, accepted ? password : "");
        if (!account || !accepted || !matches) {
          return fail(reply, 401, "INVALID_CREDENTIALS", "E-mail ou senha inválidos.");
        }

        const { id, name, theme } = account;
        const token = newToken();
        await query("INSERT INTO sessions (token_hash, user_id) VALUES ($1, $2)", [
          tokenHash(token),
          id,
        ]);
        return reply
          .header("Set-Cookie", sessionCookie(token, secure))
          .send({ user: { id, name, email, theme } });
      });

      auth.get("/auth/session", async (request, reply) => {
        const token = readToken(request.headers.cookie);
        if (token) {
          const result = await query<User>(
            `SELECT users.id, users.name, users.email, users.theme
             FROM sessions JOIN users ON users.id = sessions.user_id
             WHERE sessions.token_hash = $1`,
            [tokenHash(token)],
          );
          if (result.rows[0]) {
            return reply
              .header("Set-Cookie", sessionCookie(token, secure))
              .send({ user: result.rows[0] });
          }
        }
        return fail(reply, 401, "SESSION_REQUIRED", "Entre para continuar.");
      });

      auth.put("/me/theme", { bodyLimit: 8192 }, async (request, reply) => {
        const token = readToken(request.headers.cookie);
        if (!token) return fail(reply, 401, "SESSION_REQUIRED", "Entre para continuar.");

        const body = bodyFields(request.body);
        const { theme } = body;
        if (Object.keys(body).length !== 1 || (theme !== "light" && theme !== "dark")) {
          return fail(reply, 400, "VALIDATION", "Informe um tema válido.", "theme");
        }

        const result = await query<{ theme: "light" | "dark" }>(
          `UPDATE users SET theme = $1
           FROM sessions WHERE sessions.token_hash = $2 AND users.id = sessions.user_id
           RETURNING users.theme`,
          [theme, tokenHash(token)],
        );
        if (!result.rows[0]) return fail(reply, 401, "SESSION_REQUIRED", "Entre para continuar.");
        return reply.send(result.rows[0]);
      });

      auth.post("/auth/logout", { bodyLimit: 8192 }, async (request, reply) => {
        if (
          !request.body ||
          typeof request.body !== "object" ||
          Array.isArray(request.body) ||
          Object.keys(request.body).length
        ) {
          return fail(reply, 400, "VALIDATION", "Envie um objeto JSON vazio.");
        }
        const token = readToken(request.headers.cookie);
        if (token) {
          await query("DELETE FROM sessions WHERE token_hash = $1", [tokenHash(token)]);
        }
        return reply.header("Set-Cookie", sessionCookie("", secure)).code(204).send();
      });
    },
    { prefix: "/api" },
  );
}
