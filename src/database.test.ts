import assert from "node:assert/strict";
import { test } from "node:test";
import { createApp } from "./app.js";
import { createDatabase } from "./database.js";

test("PostgreSQL cancels long statements and the pool remains usable", {
  skip: !process.env.TEST_DATABASE_URL && "Set TEST_DATABASE_URL to run the PostgreSQL integration test",
}, async (t) => {
  const url = new URL(process.env.TEST_DATABASE_URL!);
  const config = {
    host: url.hostname,
    port: Number(url.port || 5432),
    name: decodeURIComponent(url.pathname.slice(1)),
    user: decodeURIComponent(url.username),
    password: decodeURIComponent(url.password),
    poolMax: 1,
    connectTimeoutMs: 3000,
    idleTimeoutMs: 30000,
    statementTimeoutMs: 1000,
  };
  const database = createDatabase(config);
  const app = createApp({ database, logger: false });
  t.after(() => app.close());
  app.get("/slow-test", async () => database.query("SELECT pg_sleep(2)"));
  const setting = await database.query("SHOW statement_timeout");
  assert.equal(setting.rows[0]?.statement_timeout, "1s");
  const simultaneous = await Promise.all([
    database.query("SELECT pg_backend_pid() AS pid, pg_sleep(0.02)"),
    database.query("SELECT pg_backend_pid() AS pid, pg_sleep(0.02)"),
  ]);
  assert.equal(simultaneous[0]?.rows[0]?.pid, simultaneous[1]?.rows[0]?.pid);
  await assert.rejects(database.query("SELECT pg_sleep(2)"), { code: "57014" });
  const response = await app.inject("/slow-test");
  assert.equal(response.statusCode, 500);
  assert.equal(response.json().error.code, "INTERNAL_SERVER_ERROR");
  assert.equal(response.json().error.message, "Internal server error");
  assert.equal((await app.inject("/health")).statusCode, 200);
  const unlimited = createDatabase({ ...config, statementTimeoutMs: 0 });
  t.after(() => unlimited.close());
  assert.equal((await unlimited.query("SHOW statement_timeout")).rows[0]?.statement_timeout, "0");
});
