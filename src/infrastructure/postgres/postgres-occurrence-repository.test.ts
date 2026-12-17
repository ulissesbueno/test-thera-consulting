import assert from "node:assert/strict";
import { test } from "node:test";
import pg from "pg";
import { createApp } from "../../app.js";
import type { Database } from "../../database.js";

test("PostgreSQL preserves PIAP authors, recent comments and escalation links", {
  skip: !process.env.TEST_DATABASE_URL && "Set TEST_DATABASE_URL to run the PostgreSQL integration test",
}, async (t) => {
  const client = new pg.Client({ connectionString: process.env.TEST_DATABASE_URL });
  await client.connect();
  t.after(async () => { await client.end(); });
  await client.query("BEGIN");
  await client.query(`
    CREATE TEMP TABLE pessoa (id integer PRIMARY KEY, nome text, cargo text);
    CREATE TEMP TABLE piap (
      id bigint PRIMARY KEY, planta_id integer, reuniao_id bigint, criado_por integer,
      problema text, impacto text, acao_imediata text, top3 boolean, go_and_see boolean,
      suporte_solicitado boolean, status text, criado_em timestamp
    );
    CREATE TEMP TABLE escalonamento (
      id bigint PRIMARY KEY, piap_id bigint, nivel_origem text, nivel_destino text,
      campo_escalonado_id bigint, motivo text, criado_em timestamp
    );
    CREATE TEMP TABLE comentario (
      id bigint PRIMARY KEY, entidade_tipo text, entidade_id bigint, pessoa_id integer,
      texto text, criado_em timestamp
    );
    INSERT INTO pessoa VALUES (1, 'Autora', 'Operadora'), (2, 'Comentador', NULL);
    INSERT INTO piap VALUES
      (1, 3, 10, 1, 'Problema', 'Impacto', 'Contenção', true, false, true, 'ABERTO', '2026-01-01 08:00:00'),
      (2, 3, 10, NULL, NULL, NULL, NULL, false, NULL, NULL, 'FECHADO', NULL);
    INSERT INTO escalonamento VALUES
      (10, 1, 'N1', 'N2', NULL, 'Primeiro', '2026-01-01 09:00:00'),
      (11, 1, 'N2', 'N3', 10, 'Segundo', '2026-01-01 10:00:00'),
      (12, 1, 'N3', 'N4', 11, 'Terceiro', '2026-01-01 11:00:00'),
      (13, 2, 'N1', 'N2', 999, NULL, NULL);
    INSERT INTO comentario
      SELECT n, 'PIAP', 1, CASE WHEN n = 6 THEN NULL ELSE 2 END,
        'Comentário ' || n, timestamp '2026-01-01' + n * interval '1 hour'
      FROM generate_series(1, 6) n;
    INSERT INTO comentario VALUES (7, 'REUNIAO', 1, 2, 'Não incluir', now());
  `);
  const queries: { sql: string; parameters: readonly unknown[] }[] = [];
  const database: Database = {
    async query(sql, parameters = []) {
      queries.push({ sql, parameters });
      const result = await client.query(sql, [...parameters]);
      return { rows: result.rows, rowCount: result.rowCount };
    },
    async close() {},
  };
  const app = createApp({ database, logger: false });
  t.after(() => app.close());

  const piaps = (await app.inject("/api/piaps?status=aberto&top3=sim")).json();
  assert.equal(piaps.total, 1);
  assert.equal(piaps.consultas_sql, 1);
  assert.deepEqual(piaps.itens[0], {
    id: 1, planta_id: 3, reuniao_id: 10,
    criado_por: { id: 1, nome: "Autora", cargo: "Operadora" },
    problema: "Problema", impacto: "Impacto", acao_imediata: "Contenção",
    top3: true, go_and_see: false, suporte_solicitado: true, status: "ABERTO",
    criado_em: "2026-01-01 08:00:00",
    escalonamentos: [
      { id: 10, nivel_origem: "N1", nivel_destino: "N2", campo_escalonado_id: null, motivo: "Primeiro", criado_em: "2026-01-01 09:00:00" },
      { id: 11, nivel_origem: "N2", nivel_destino: "N3", campo_escalonado_id: 10, motivo: "Segundo", criado_em: "2026-01-01 10:00:00" },
      { id: 12, nivel_origem: "N3", nivel_destino: "N4", campo_escalonado_id: 11, motivo: "Terceiro", criado_em: "2026-01-01 11:00:00" },
    ],
    comentarios: [6, 5, 4, 3, 2].map((id) => ({
      id, autor: id === 6 ? "N/A" : "Comentador", texto: `Comentário ${id}`,
      criado_em: `2026-01-01 0${id}:00:00`,
    })),
  });
  const escalations = (await app.inject("/api/escalonamentos?nivelOrigem=n2")).json();
  assert.equal(escalations.total, 1);
  assert.deepEqual(escalations.itens[0], {
    id: 11, piap_id: 1, nivel_origem: "N2", nivel_destino: "N3",
    campo_escalonado_id: 10,
    escalonamento_anterior: { id: 10, nivel_origem: "N1", nivel_destino: "N2" },
    motivo: "Segundo", criado_em: "2026-01-01 10:00:00",
    piap_resumo: { problema: "Problema", status: "ABERTO", planta_id: 3 },
  });
  const all = (await app.inject("/api/escalonamentos")).json().itens;
  assert.equal(all[2].escalonamento_anterior.id, 11);
  assert.equal(all[3].campo_escalonado_id, 999);
  assert.equal(all[3].escalonamento_anterior, null);
  const closed = (await app.inject("/api/piaps?status=fechado&top3=nao")).json().itens[0];
  assert.equal(closed.criado_por, null);
  assert.deepEqual(closed.comentarios, []);
  assert.equal(closed.problema, "");
  assert.equal(closed.criado_em, "");
  assert.equal(queries.length, 4);

  await client.query(`
    INSERT INTO piap (id, status, top3)
      SELECT n, 'ABERTO', true FROM generate_series(3, 25) n;
    INSERT INTO escalonamento (id, piap_id, nivel_origem, nivel_destino)
      SELECT n, 1, 'N1', 'N2' FROM generate_series(14, 35) n;
  `);
  const limitedPiaps = (await app.inject("/api/piaps")).json();
  assert.equal(limitedPiaps.total, 12);
  assert.deepEqual(limitedPiaps.itens.map((item: { id: number }) => item.id),
    Array.from({ length: 12 }, (_, i) => i + 1));
  const limitedEscalations = (await app.inject("/api/escalonamentos")).json();
  assert.equal(limitedEscalations.total, 15);
  assert.deepEqual(limitedEscalations.itens.map((item: { id: number }) => item.id),
    Array.from({ length: 15 }, (_, i) => i + 10));
});
