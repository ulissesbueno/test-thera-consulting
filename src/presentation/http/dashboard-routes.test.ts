import assert from "node:assert/strict";
import { test } from "node:test";
import { createApp } from "../../app.js";
import type { Database } from "../../database.js";

test("dashboard validates identifiers and days, and reports missing plants", async (t) => {
  const calls: unknown[][] = [];
  const database: Database = {
    async query(_sql, params = []) {
      calls.push([...params]);
      return { rows: [], rowCount: 0 };
    },
    async close() {},
  };
  const app = createApp({ database, logger: false });
  t.after(() => app.close());
  for (const id of ["abc", "-1", "2147483648"]) {
    const response = await app.inject(`/api/dashboard/${id}`);
    assert.equal(response.statusCode, 400);
    assert.deepEqual(response.json(), { erro: "ID de planta inválido" });
  }
  assert.equal(calls.length, 0);
  for (const [days, limit] of [["1", 1], ["30", 30], ["+2", 2], ["0", 10], ["31", 10], ["x", 10]] as const) {
    const response = await app.inject(`/api/dashboard/1?dias=${encodeURIComponent(days)}`);
    assert.equal(response.statusCode, 404);
    assert.deepEqual(response.json(), { erro: "Planta não encontrada" });
    assert.deepEqual(calls.at(-1), [1, limit]);
  }
});

test("dashboard calculates measurements after one repository query", async (t) => {
  let queries = 0;
  const database: Database = {
    async query() {
      queries++;
      return { rowCount: 1, rows: [{
        planta: { id: 1, nome: "Unidade", codigo: "U" },
        snapshots: [{
          id: 2, planta_id: 1, periodo: "2026-01-01", delay: 4, speed_loss: 5,
          waste: 2, oee: 80, kpi_json: { trend: "QUEDA" }, recalculado: true,
          medicoes: [{
            medicao_id: 3, indicador_id: 1, nome: "OEE", unidade: "%",
            real: 70, acumulado: 75, override_valor: "80", meta_padrao: 85,
            meta_periodo: "90", tipo_periodo: "MES", origem: "MANUAL",
            limite_verde: 85, limite_amarelo: 75,
          }],
        }],
      }] };
    },
    async close() {},
  };
  const app = createApp({ database, logger: false });
  t.after(() => app.close());
  const response = await app.inject("/api/dashboard/1");
  assert.equal(response.statusCode, 200);
  const payload = response.json();
  assert.equal(queries, 1);
  assert.equal(payload.consultas_sql, 1);
  assert.deepEqual(payload.planta, { id: 1, nome: "Unidade", codigo: "U" });
  assert.deepEqual(payload.snapshots, [{
    id: 2, planta_id: 1, periodo: "2026-01-01", delay: 4, speed_loss: 5,
    waste: 2, oee: 80, recalculado: true, tendencia: "QUEDA",
    kpis: [{
      medicao_id: 3, indicador_id: 1, nome: "OEE", unidade: "%",
      real: 70, acumulado: 75, origem: "MANUAL", override_valor: 80,
      valor_efetivo: 80, meta: 90, tipo_periodo: "MES", semaforo: "AMARELO",
    }],
  }]);
});

test("dashboard database errors use the sanitized error response", async (t) => {
  const database: Database = {
    async query() { throw new Error("private database detail"); },
    async close() {},
  };
  const app = createApp({ database, logger: false });
  t.after(() => app.close());
  const response = await app.inject("/api/dashboard/1");
  assert.equal(response.statusCode, 500);
  assert.equal(response.json().error.code, "INTERNAL_SERVER_ERROR");
  assert.equal(response.body.includes("private database detail"), false);
});
