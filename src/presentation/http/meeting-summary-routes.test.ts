import assert from "node:assert/strict";
import { test } from "node:test";
import { createApp } from "../../app.js";
import type { Database } from "../../database.js";

const completeMeeting = {
  id: 1,
  planta_id: 2,
  planta: { nome: "Planta Beta", codigo: "BET" },
  nivel: "N1",
  data_reuniao: "2026-12-01",
  dia_semana: "TERCA",
  inicio: "2026-12-01 08:00:00",
  fim: "2026-12-01 08:20:00",
  status: "REALIZADA",
  campo_timer_segundos: 1200,
  resumo_texto: "Resumo da reunião",
};

const completeSummaryRow: Record<string, unknown> = {
  reuniao: completeMeeting,
  tempo_total_pilares_segundos: 900,
  participantes: [{
    pessoa_id: 10,
    nome: "Ana Silva",
    email: "ana@example.test",
    cargo: "Supervisora",
    presente: true,
    papel: "FACILITADOR",
  }],
  pilares: [{
    pilar_id: 3,
    descricao: "Segurança",
    ordem: 1,
    timer_segundos: 900,
    observacao: "Sem ocorrências",
  }],
  indicadores: [
    {
      id: 20,
      indicador_id: 4,
      nome: "OEE",
      unidade: "%",
      periodo: "2026-12-01",
      real: 68,
      acumulado: 70,
      override_valor: "75.5",
      origem: "OVERRIDE_MANUAL",
      limite_verde: 70,
      limite_amarelo: 80,
    },
    {
      id: 21,
      indicador_id: 5,
      nome: "Waste",
      unidade: "%",
      periodo: "2026-12-01",
      real: 4,
      acumulado: 4,
      override_valor: null,
      origem: "SISTEMA",
      limite_verde: 5,
      limite_amarelo: 8,
    },
  ],
  planos_acao: [{
    id: 30,
    dono: { id: 10, nome: "Ana Silva", cargo: "Supervisora" },
    descricao: "Inspecionar equipamento",
    prazo: "2026-12-10",
    status: "EM_ANDAMENTO",
    semaforo: "VERDE",
    concluido: false,
    comentarios: [{ texto: "Peça solicitada", criado_em: "2026-12-02 09:00:00" }],
  }],
  piaps: [{
    id: 40,
    criado_por_id: 10,
    problema: "Vibração acima do limite",
    impacto: "Redução de velocidade",
    acao_imediata: "Inspeção inicial",
    top3: true,
    go_and_see: true,
    suporte_solicitado: false,
    status: "EM_TRATATIVA",
    criado_em: "2026-12-01 08:10:00",
    escalonamentos: [{
      id: 50,
      nivel_origem: "N1",
      nivel_destino: "N2",
      campo_escalonado_id: null,
      motivo: "Necessário suporte técnico",
    }],
  }],
  comentarios: [{
    id: 60,
    autor: "Ana Silva",
    texto: "Acompanhar no próximo turno",
    criado_em: "2026-12-01 08:30:00",
  }],
};

function createTestDatabase(rows: Record<string, unknown>[]) {
  const calls: { sql: string; parameters: readonly unknown[] }[] = [];
  const database: Database = {
    async query(sql, parameters = []) {
      calls.push({ sql, parameters });
      return { rows, rowCount: rows.length };
    },
    async close() {},
  };

  return { database, calls };
}

test("returns 404 when the meeting does not exist", async (context) => {
  const fixture = createTestDatabase([]);
  const app = createApp({ database: fixture.database, logger: false });
  context.after(() => app.close());

  const response = await app.inject({ method: "GET", url: "/api/reunioes/999999/resumo" });

  assert.equal(response.statusCode, 404);
  assert.deepEqual(response.json(), { erro: "Reunião não encontrada" });
  assert.equal(fixture.calls.length, 1);
  assert.deepEqual(fixture.calls[0]?.parameters, ["999999"]);
});

test("returns the full summary contract and calculates overrides and semaphores", async (context) => {
  const fixture = createTestDatabase([completeSummaryRow]);
  const app = createApp({ database: fixture.database, logger: false });
  context.after(() => app.close());

  const response = await app.inject({ method: "GET", url: "/api/reunioes/1/resumo" });
  const payload = response.json();

  assert.equal(response.statusCode, 200);
  assert.deepEqual(Object.keys(payload), [
    "tempo_ms",
    "consultas_sql",
    "reuniao",
    "tempo_total_pilares_segundos",
    "participantes",
    "pilares",
    "indicadores",
    "planos_acao",
    "piaps",
    "comentarios",
  ]);
  assert.equal(typeof payload.tempo_ms, "number");
  assert.equal(payload.consultas_sql, 1);
  assert.equal(payload.tempo_total_pilares_segundos, 900);
  assert.equal(payload.participantes[0].nome, "Ana Silva");
  assert.equal(payload.pilares[0].descricao, "Segurança");
  assert.deepEqual(payload.indicadores, [
    {
      id: 20,
      indicador_id: 4,
      nome: "OEE",
      unidade: "%",
      periodo: "2026-12-01",
      real: 68,
      acumulado: 70,
      override_valor: 75.5,
      origem: "OVERRIDE_MANUAL",
      valor_efetivo: 75.5,
      semaforo: "AMARELO",
    },
    {
      id: 21,
      indicador_id: 5,
      nome: "Waste",
      unidade: "%",
      periodo: "2026-12-01",
      real: 4,
      acumulado: 4,
      override_valor: null,
      origem: "SISTEMA",
      valor_efetivo: 4,
      semaforo: "VERDE",
    },
  ]);
  assert.equal(payload.planos_acao[0].dono.nome, "Ana Silva");
  assert.equal(payload.planos_acao[0].comentarios[0].texto, "Peça solicitada");
  assert.equal(payload.piaps[0].escalonamentos[0].nivel_destino, "N2");
  assert.equal(payload.comentarios[0].autor, "Ana Silva");
  assert.equal(fixture.calls.length, 1);
});

test("returns empty related collections and a null plant when related data is absent", async (context) => {
  const fixture = createTestDatabase([{
    reuniao: { ...completeMeeting, planta: null },
    tempo_total_pilares_segundos: 0,
    participantes: [],
    pilares: [],
    indicadores: [],
    planos_acao: [],
    piaps: [],
    comentarios: [],
  }]);
  const app = createApp({ database: fixture.database, logger: false });
  context.after(() => app.close());

  const response = await app.inject({ method: "GET", url: "/api/reunioes/1/resumo" });
  const payload = response.json();

  assert.equal(response.statusCode, 200);
  assert.equal(payload.reuniao.planta, null);
  assert.equal(payload.tempo_total_pilares_segundos, 0);
  assert.deepEqual(payload.participantes, []);
  assert.deepEqual(payload.pilares, []);
  assert.deepEqual(payload.indicadores, []);
  assert.deepEqual(payload.planos_acao, []);
  assert.deepEqual(payload.piaps, []);
  assert.deepEqual(payload.comentarios, []);
});

test("rejects malformed or out-of-range meeting IDs", async (context) => {
  const fixture = createTestDatabase([]);
  const app = createApp({ database: fixture.database, logger: false });
  context.after(() => app.close());

  const malformed = await app.inject({ method: "GET", url: "/api/reunioes/abc/resumo" });
  const outOfRange = await app.inject({
    method: "GET",
    url: "/api/reunioes/9223372036854775808/resumo",
  });

  assert.equal(malformed.statusCode, 400);
  assert.deepEqual(malformed.json(), { erro: "ID de reunião inválido" });
  assert.equal(outOfRange.statusCode, 400);
  assert.deepEqual(outOfRange.json(), { erro: "ID de reunião inválido" });
  assert.equal(fixture.calls.length, 0);
});