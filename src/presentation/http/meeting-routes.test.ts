import assert from "node:assert/strict";
import { test } from "node:test";
import { createApp } from "../../app.js";
import type { Database } from "../../database.js";

const meetingRow: Record<string, unknown> = {
  id: "42",
  planta_id: 2,
  planta_nome: "Planta Beta (BET)",
  nivel: "N1",
  data_reuniao: "2026-12-01",
  dia_semana: "TERCA",
  inicio: "2026-12-01 08:00:00",
  fim: "2026-12-01 08:20:00",
  status: "REALIZADA",
  campo_timer_segundos: 1200,
  resumo_texto: "Resumo da reunião",
  total_participantes: 5,
  total_presentes: 4,
  total_piaps: 2,
  total_planos_abertos: 3,
};

function createDatabase(
  rows: Record<string, unknown>[] = [meetingRow],
  fail = false,
): { database: Database; queries: { sql: string; parameters: readonly unknown[] }[] } {
  const queries: { sql: string; parameters: readonly unknown[] }[] = [];

  return {
    queries,
    database: {
      async query(sql, parameters = []) {
        queries.push({ sql, parameters });
        if (fail) throw new Error("database internals must not leak");
        return { rows, rowCount: rows.length };
      },
      async close() {},
    },
  };
}

test("lists meetings with the legacy response shape using one parameterized SQL query", async (context) => {
  const fixture = createDatabase();
  const app = createApp({ database: fixture.database, logger: false });
  context.after(() => app.close());

  const response = await app.inject({
    method: "GET",
    url: "/api/reunioes?plantaId=2&nivel=n1&turno=manha",
  });
  const payload = response.json();

  assert.equal(response.statusCode, 200);
  assert.deepEqual(Object.keys(payload), ["total", "tempo_ms", "consultas_sql", "itens"]);
  assert.equal(payload.total, 1);
  assert.equal(payload.consultas_sql, 1);
  assert.deepEqual(payload.itens, [{ ...meetingRow, id: 42 }]);
  assert.equal(fixture.queries.length, 1);
  assert.deepEqual(fixture.queries[0]?.parameters, [2, "N1", "A", 12]);
  assert.match(fixture.queries[0]?.sql ?? "", /\$1::integer/);
  assert.match(fixture.queries[0]?.sql ?? "", /presence_counts/);
  assert.match(fixture.queries[0]?.sql ?? "", /piap_counts/);
  assert.match(fixture.queries[0]?.sql ?? "", /action_counts/);
});

test("rejects an invalid plant filter with the legacy 400 payload", async (context) => {
  const fixture = createDatabase();
  const app = createApp({ database: fixture.database, logger: false });
  context.after(() => app.close());

  const response = await app.inject({ method: "GET", url: "/api/reunioes?plantaId=abc" });

  assert.equal(response.statusCode, 400);
  assert.deepEqual(response.json(), {
    erro: "plantaId inválido",
    valor_recebido: "abc",
  });
  assert.equal(fixture.queries.length, 0);
});

test("rejects an invalid level with the legacy 400 payload", async (context) => {
  const fixture = createDatabase();
  const app = createApp({ database: fixture.database, logger: false });
  context.after(() => app.close());

  const response = await app.inject({ method: "GET", url: "/api/reunioes?nivel=N9" });

  assert.equal(response.statusCode, 400);
  assert.deepEqual(response.json(), {
    erro: "nivel inválido",
    valores_aceitos: ["N1", "N2", "N3", "N4", "N5"],
  });
  assert.equal(fixture.queries.length, 0);
});

test("ignores an unknown shift to preserve legacy behavior", async (context) => {
  const fixture = createDatabase([]);
  const app = createApp({ database: fixture.database, logger: false });
  context.after(() => app.close());

  const response = await app.inject({ method: "GET", url: "/api/reunioes?turno=XYZ" });

  assert.equal(response.statusCode, 200);
  assert.equal(response.json().total, 0);
  assert.deepEqual(fixture.queries[0]?.parameters, [null, null, null, 12]);
});

test("returns an empty compatible response when no meetings match", async (context) => {
  const fixture = createDatabase([]);
  const app = createApp({ database: fixture.database, logger: false });
  context.after(() => app.close());

  const response = await app.inject({
    method: "GET",
    url: "/api/reunioes?plantaId=2147483647",
  });
  const payload = response.json();

  assert.equal(response.statusCode, 200);
  assert.equal(payload.total, 0);
  assert.equal(payload.consultas_sql, 1);
  assert.deepEqual(payload.itens, []);
});

test("does not leak database details when listing fails", async (context) => {
  const fixture = createDatabase([], true);
  const app = createApp({ database: fixture.database, logger: false });
  context.after(() => app.close());

  const response = await app.inject({ method: "GET", url: "/api/reunioes" });
  const payload = response.json();

  assert.equal(response.statusCode, 500);
  assert.equal(payload.error.code, "INTERNAL_SERVER_ERROR");
  assert.equal(JSON.stringify(payload).includes("database internals"), false);
});