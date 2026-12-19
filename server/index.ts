import Fastify from "fastify";
import { registerAuth } from "./auth/routes.ts";
import { registerBoard } from "./board/routes.ts";
import { createDatabase } from "./database.ts";

const app = Fastify();
const database = createDatabase();

database.on("error", () => {
  process.stderr.write("Conexão ociosa com o PostgreSQL interrompida.\n");
});
app.addHook("onClose", async () => database.end());

app.get("/api/health", async (_request, reply) => {
  reply.header("Cache-Control", "no-store");
  try {
    const migration = await database.query(
      "SELECT version FROM schema_migrations WHERE version = '001'",
    );
    if (migration.rowCount === 1) {
      return { status: "ok" };
    }
  } catch {
    // Keep connection and SQL details out of the response.
  }
  return reply.code(503).send({
    error: { code: "UNAVAILABLE", message: "Banco de dados indisponível." },
  });
});

try {
  await registerAuth(app, database, process.env.AUTH_ORIGIN ?? "http://localhost:5173");
  await registerBoard(app, database, process.env.AUTH_ORIGIN ?? "http://localhost:5173");
  await app.listen({ host: "127.0.0.1", port: 3001 });
  for (const signal of ["SIGINT", "SIGTERM"] as const) {
    process.once(signal, () => {
      void app.close().catch(() => {
        process.exitCode = 1;
      });
    });
  }
} catch {
  await app.close();
  process.stderr.write("Não foi possível iniciar a API em 127.0.0.1:3001.\n");
  process.exitCode = 1;
}
