import assert from "node:assert/strict";
import { test } from "node:test";
import { calculateDashboardKpi, dashboardTrend, parseDashboardNumber } from "./dashboard.js";
import type { DashboardMeasurement } from "./dashboard.js";

const base: DashboardMeasurement = {
  medicao_id: 1, indicador_id: 1, nome: "Delay", unidade: "%",
  real: 5, acumulado: 6, override_valor: null, meta_padrao: 8,
  meta_periodo: null, tipo_periodo: null, origem: "SISTEMA",
  limite_verde: 4, limite_amarelo: 8,
};

test("dashboard semaphore boundaries are directional and include the limits", () => {
  for (const [value, color] of [[4, "VERDE"], [4.01, "AMARELO"], [8, "AMARELO"], [8.01, "VERMELHO"]] as const) {
    assert.equal(calculateDashboardKpi({ ...base, real: value }).semaforo, color);
  }
  for (const [value, color] of [[85, "VERDE"], [84.99, "AMARELO"], [75, "AMARELO"], [74.99, "VERMELHO"]] as const) {
    assert.equal(calculateDashboardKpi({ ...base, nome: "OEE", limite_verde: 85, limite_amarelo: 75, real: value }).semaforo, color);
  }
  assert.equal(calculateDashboardKpi({ ...base, limite_verde: null, limite_amarelo: null }).semaforo, "VERDE");
});

test("overrides, goals and period fallbacks preserve original values", () => {
  const result = calculateDashboardKpi({
    ...base, override_valor: "0", meta_periodo: "10.5", tipo_periodo: "MES",
  });
  assert.equal(result.real, 5);
  assert.equal(result.acumulado, 6);
  assert.equal(result.override_valor, 0);
  assert.equal(result.valor_efetivo, 0);
  assert.equal(result.semaforo, "VERDE");
  assert.equal(result.meta, 10.5);
  assert.equal(result.tipo_periodo, "MES");
  const fallback = calculateDashboardKpi({ ...base, override_valor: "erro", meta_periodo: "erro", tipo_periodo: " " });
  assert.equal(fallback.override_valor, null);
  assert.equal(fallback.valor_efetivo, 5);
  assert.equal(fallback.meta, 8);
  assert.equal(fallback.tipo_periodo, "DIA");
});

test("numbers use legacy invariant group separator and reject invalid input", () => {
  assert.equal(parseDashboardNumber(" 1,5 "), 15);
  assert.equal(parseDashboardNumber("-1,234.5"), -1234.5);
  assert.equal(parseDashboardNumber("1e2"), 100);
  for (const value of [null, "", " ", "12x", "Infinity", "0x10"]) {
    assert.equal(parseDashboardNumber(value), null);
  }
});

test("trend uses tendencia before trend and defaults to ESTAVEL", () => {
  assert.equal(dashboardTrend({ tendencia: "QUEDA", trend: "MELHORA" }, 80, 90), "QUEDA");
  assert.equal(dashboardTrend({ trend: "MELHORA" }, 80, 90), "MELHORA");
  for (const value of [null, [], {}, { tendencia: "", trend: "QUEDA" }, { tendencia: 42 }]) {
    assert.equal(dashboardTrend(value, 80, null), "ESTAVEL");
  }
  assert.equal(dashboardTrend({ tendencia: 42 }, 80.51, 80), "MELHORA");
  assert.equal(dashboardTrend({ tendencia: {} }, 79.49, 80), "QUEDA");
  assert.equal(dashboardTrend({ trend: 3 }, 80.5, 80), "ESTAVEL");
  assert.equal(dashboardTrend({ tendencia: null }, 90, 80), "ESTAVEL");
  assert.equal(dashboardTrend({ tendencia: 42 }, 90, -1), "ESTAVEL");
});
