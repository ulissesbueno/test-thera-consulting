import assert from "node:assert/strict";
import { test } from "node:test";
import { createApp } from "./app.js";
import type { Database } from "./database.js";

function createTestDatabase(query: Database["query"]): Database {
  return { query, close: async () => undefined };
}

test("health returns 200 when PostgreSQL responds", async (context) => {
  let queriedSql = "";
  const app = createApp({
    database: createTestDatabase(async (sql) => {
      queriedSql = sql;
      return { rows: [], rowCount: 0 };
    }),
    logger: false,
  });
  context.after(() => app.close());

  const response = await app.inject({ method: "GET", url: "/health" });

  assert.equal(response.statusCode, 200);
  assert.deepEqual(response.json(), {
    status: "ok",
    service: "pgr-cr-digital-api",
    database: "ok",
  });
  assert.equal(queriedSql, "SELECT 1");
});

test("health returns a sanitized 503 when PostgreSQL is unavailable", async (context) => {
  const app = createApp({
    database: createTestDatabase(async () => {
      throw new Error("connection details must not leak");
    }),
    logger: false,
  });
  context.after(() => app.close());

  const response = await app.inject({ method: "GET", url: "/health" });
  const payload = response.json();

  assert.equal(response.statusCode, 503);
  assert.equal(payload.error.code, "DEPENDENCY_UNAVAILABLE");
  assert.equal(payload.error.message, "Database unavailable");
  assert.equal(JSON.stringify(payload).includes("connection details"), false);
});

test("unknown routes use the common error envelope", async (context) => {
  const app = createApp({
    database: createTestDatabase(async () => ({ rows: [], rowCount: 0 })),
    logger: false,
  });
  context.after(() => app.close());

  const response = await app.inject({ method: "GET", url: "/missing" });
  const payload = response.json();

  assert.equal(response.statusCode, 404);
  assert.equal(payload.error.code, "NOT_FOUND");
  assert.equal(typeof payload.error.requestId, "string");
});