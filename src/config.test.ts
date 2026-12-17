import assert from "node:assert/strict";
import { test } from "node:test";
import { loadConfig } from "./config.js";

test("loads local defaults matching the existing PostgreSQL compose service", () => {
  const config = loadConfig({});

  assert.equal(config.port, 3400);
  assert.equal(config.database.host, "localhost");
  assert.equal(config.database.port, 55432);
  assert.equal(config.database.name, "pgr_teste");
  assert.equal(config.database.poolMax, 10);
  assert.equal(config.database.connectTimeoutMs, 3000);
  assert.equal(config.database.idleTimeoutMs, 30000);
  assert.equal(config.database.statementTimeoutMs, 15000);
});

test("rejects an invalid API port", () => {
  assert.throws(() => loadConfig({ PORT: "70000" }), /PORT/);
});

test("rejects the local development database password in production", () => {
  assert.throws(() => loadConfig({ NODE_ENV: "production" }), /PGR_DB_PASSWORD/);
});

test("validates and applies pool and query timeout settings", () => {
  const config = loadConfig({
    PGR_DB_POOL_MAX: "4",
    PGR_DB_CONNECT_TIMEOUT_MS: "1000",
    PGR_DB_IDLE_TIMEOUT_MS: "5000",
    PGR_DB_STATEMENT_TIMEOUT_MS: "0",
  });
  assert.equal(config.database.poolMax, 4);
  assert.equal(config.database.connectTimeoutMs, 1000);
  assert.equal(config.database.idleTimeoutMs, 5000);
  assert.equal(config.database.statementTimeoutMs, 0);

  for (const [key, value] of [
    ["PGR_DB_POOL_MAX", "0"],
    ["PGR_DB_POOL_MAX", "101"],
    ["PGR_DB_CONNECT_TIMEOUT_MS", "0"],
    ["PGR_DB_IDLE_TIMEOUT_MS", "-1"],
    ["PGR_DB_STATEMENT_TIMEOUT_MS", "-1"],
    ["PGR_DB_STATEMENT_TIMEOUT_MS", "600001"],
    ["PGR_DB_STATEMENT_TIMEOUT_MS", ""],
    ["PGR_DB_STATEMENT_TIMEOUT_MS", "  "],
    ["PGR_DB_POOL_MAX", "abc"],
  ]) {
    assert.throws(() => loadConfig({ [key]: value }), new RegExp(key));
  }
});