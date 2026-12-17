import assert from "node:assert/strict";
import { test } from "node:test";
import { loadConfig } from "./config.js";

test("loads local defaults matching the existing PostgreSQL compose service", () => {
  const config = loadConfig({});

  assert.equal(config.port, 3400);
  assert.equal(config.database.host, "localhost");
  assert.equal(config.database.port, 55432);
  assert.equal(config.database.name, "pgr_teste");
});

test("rejects an invalid API port", () => {
  assert.throws(() => loadConfig({ PORT: "70000" }), /PORT/);
});

test("rejects the local development database password in production", () => {
  assert.throws(() => loadConfig({ NODE_ENV: "production" }), /PGR_DB_PASSWORD/);
});