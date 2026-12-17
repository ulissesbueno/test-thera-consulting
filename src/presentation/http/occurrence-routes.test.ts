import assert from "node:assert/strict";
import { test } from "node:test";
import { createApp } from "../../app.js";
import type { Database } from "../../database.js";

function fixture(items: unknown[] = []) {
  const queries: { sql: string; parameters: readonly unknown[] }[] = [];
  const database: Database = {
    async query(sql, parameters = []) {
      queries.push({ sql, parameters });
      return { rows: items.map((item) => ({ item })), rowCount: items.length };
    },
    async close() {},
  };
  return { queries, app: createApp({ database, logger: false }) };
}

test("PIAP and escalation responses preserve items and use parameterized filters", async (t) => {
  const item = { id: 2, campo_escalonado_id: 1, escalonamento_anterior: { id: 1 } };
  const { app, queries } = fixture([item]);
  t.after(() => app.close());

  for (const [url, parameters] of [
    ["/api/piaps?status=%20aberto%20&top3=SIM", ["ABERTO", true, 12]],
    ["/api/escalonamentos?nivelOrigem=n2&nivelDestino=n3", ["N2", "N3", 15]],
  ] as const) {
    const response = await app.inject(url);
    assert.equal(response.statusCode, 200);
    const payload = response.json();
    assert.deepEqual(Object.keys(payload), ["total", "tempo_ms", "consultas_sql", "itens"]);
    assert.equal(payload.total, 1);
    assert.equal(payload.consultas_sql, 1);
    assert.equal(typeof payload.tempo_ms, "number");
    assert.deepEqual(payload.itens, [item]);
    assert.deepEqual(queries.at(-1)?.parameters, parameters);
    assert.match(queries.at(-1)?.sql ?? "", /\$1::text/);
  }
});

test("accepts top3 aliases and ignores unknown values", async (t) => {
  const { app, queries } = fixture();
  t.after(() => app.close());
  for (const [value, expected] of [
    ["true", true], ["1", true], ["sim", true],
    ["false", false], ["0", false], ["nao", false], ["outro", null], ["", null],
  ] as const) {
    const response = await app.inject(`/api/piaps?top3=${value}`);
    assert.equal(response.statusCode, 200);
    assert.deepEqual(response.json().itens, []);
    assert.deepEqual(queries.at(-1)?.parameters, [null, expected, 12]);
  }
});

test("rejects malformed filters without querying the database", async (t) => {
  const { app, queries } = fixture();
  t.after(() => app.close());
  for (const [url, error] of [
    ["/api/piaps?status=aberto%3Bdrop", "Filtro de status inválido"],
    ["/api/escalonamentos?nivelOrigem=N9", "nivelOrigem inválido"],
    ["/api/escalonamentos?nivelDestino=N0", "nivelDestino inválido"],
  ]) {
    const response = await app.inject(url!);
    assert.equal(response.statusCode, 400);
    assert.deepEqual(response.json(), { erro: error });
  }
  assert.equal(queries.length, 0);
});

test("does not expose database failures", async (t) => {
  const database: Database = {
    async query() { throw new Error("private database detail"); },
    async close() {},
  };
  const app = createApp({ database, logger: false });
  t.after(() => app.close());
  for (const url of ["/api/piaps", "/api/escalonamentos"]) {
    const response = await app.inject(url);
    assert.equal(response.statusCode, 500);
    assert.equal(response.json().error.code, "INTERNAL_SERVER_ERROR");
    assert.doesNotMatch(response.body, /private database detail/);
  }
});
