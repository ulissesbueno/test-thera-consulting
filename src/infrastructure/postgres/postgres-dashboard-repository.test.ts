import assert from "node:assert/strict";
import { test } from "node:test";
import pg from "pg";
import { createApp } from "../../app.js";
import type { Database } from "../../database.js";

test("PostgreSQL dashboard selects snapshots, measurements and period goals", {
  skip: !process.env.TEST_DATABASE_URL && "Set TEST_DATABASE_URL to run the PostgreSQL integration test",
}, async (t) => {
  const client = new pg.Client({ connectionString: process.env.TEST_DATABASE_URL });
  await client.connect();
  t.after(() => client.end());
  await client.query("BEGIN");
  await client.query(`
    CREATE TEMP TABLE planta (id integer PRIMARY KEY, nome text, codigo text);
    CREATE TEMP TABLE indicador (id integer PRIMARY KEY, nome text, unidade text, meta float, limite_verde float, limite_amarelo float);
    CREATE TEMP TABLE dashboard_snapshot (id bigint PRIMARY KEY, planta_id integer, periodo date, delay float, speed_loss float, waste float, oee float, kpi_json jsonb, recalculado boolean);
    CREATE TEMP TABLE indicador_valor (id bigint PRIMARY KEY, planta_id integer, indicador_id integer, periodo date, real float, acumulado float, override_valor text, origem text);
    CREATE TEMP TABLE meta_indicador (id bigint PRIMARY KEY, planta_id integer, indicador_id integer, periodo date, valor text, tipo_periodo text);
    INSERT INTO planta VALUES (1, 'Unidade', 'U'), (2, 'Vazia', 'V');
    INSERT INTO indicador VALUES (1, 'OEE', '%', 85, 85, 75), (2, 'Waste', '%', 5, 2.5, 5);
    INSERT INTO dashboard_snapshot VALUES
      (1, 1, '2026-01-01', 1, 2, 3, 80, '{"tendencia":"MELHORA"}', false),
      (2, 1, '2026-01-02', 2, 3, 4, 70, '{"trend":"QUEDA"}', true),
      (3, 1, '2026-01-02', 3, 4, 5, 75, '{}', false);
    INSERT INTO indicador_valor VALUES
      (1, 1, 1, '2026-01-02', 70, 72, '80', 'MANUAL'),
      (2, 1, 2, '2026-01-02', 4, 5, 'invalido', NULL),
      (3, 1, 1, '2026-01-01', 90, 90, NULL, 'SISTEMA'),
      (4, 2, 1, '2026-01-02', 99, 99, NULL, 'SISTEMA');
    INSERT INTO indicador_valor
      SELECT n, 1, 2, '2026-01-02', n, n, NULL, 'SISTEMA' FROM generate_series(5, 14) n;
    INSERT INTO meta_indicador VALUES
      (1, 1, 1, '2026-01-02', '90', 'MES'),
      (2, 1, 1, '2026-01-02', '100', 'ANO'),
      (3, 1, 2, '2026-01-02', 'erro', NULL);
  `);
  let queries = 0;
  const database: Database = {
    async query(sql, params = []) {
      queries++;
      const result = await client.query(sql, [...params]);
      return { rows: result.rows, rowCount: result.rowCount };
    },
    async close() {},
  };
  const app = createApp({ database, logger: false });
  t.after(() => app.close());
  const response = await app.inject("/api/dashboard/1?dias=2");
  assert.equal(response.statusCode, 200, response.body);
  const payload = response.json();
  assert.equal(queries, 1);
  assert.equal(payload.consultas_sql, 1);
  assert.deepEqual(payload.snapshots.map((s: { id: number }) => s.id), [3, 2]);
  assert.equal(payload.snapshots[0].tendencia, "ESTAVEL");
  assert.equal(payload.snapshots[1].tendencia, "QUEDA");
  assert.equal(payload.snapshots[0].kpis.length, 8);
  assert.deepEqual(payload.snapshots[0].kpis.map((k: { medicao_id: number }) => k.medicao_id), [1, 2, 5, 6, 7, 8, 9, 10]);
  assert.equal(payload.snapshots[0].kpis[0].valor_efetivo, 80);
  assert.equal(payload.snapshots[0].kpis[0].semaforo, "AMARELO");
  assert.equal(payload.snapshots[0].kpis[0].meta, 90);
  assert.equal(payload.snapshots[0].kpis[0].tipo_periodo, "MES");
  assert.equal(payload.snapshots[0].kpis[1].meta, 5);
  assert.equal(payload.snapshots[0].kpis[1].origem, "SISTEMA");
  assert.deepEqual((await app.inject("/api/dashboard/2")).json().snapshots, []);
  assert.equal((await app.inject("/api/dashboard/999")).statusCode, 404);
});
