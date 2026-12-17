export type DashboardMeasurement = {
  medicao_id: number;
  indicador_id: number;
  nome: string;
  unidade: string;
  real: number;
  acumulado: number;
  override_valor: string | null;
  meta_padrao: number;
  meta_periodo: string | null;
  tipo_periodo: string | null;
  origem: string;
  limite_verde: number | null;
  limite_amarelo: number | null;
};

export type DashboardKpi = Omit<DashboardMeasurement,
  "override_valor" | "meta_padrao" | "meta_periodo" | "limite_verde" | "limite_amarelo" | "tipo_periodo"
> & {
  override_valor: number | null;
  valor_efetivo: number;
  meta: number;
  tipo_periodo: string;
  semaforo: "VERDE" | "AMARELO" | "VERMELHO";
};

export type DashboardSnapshotRecord = {
  id: number;
  planta_id: number;
  periodo: string;
  delay: number;
  speed_loss: number;
  waste: number;
  oee: number;
  kpi_json: unknown;
  recalculado: boolean;
  medicoes: DashboardMeasurement[];
};

export type DashboardRecord = {
  planta: { id: number; nome: string; codigo: string };
  snapshots: DashboardSnapshotRecord[];
};

export type DashboardResponse = {
  planta: DashboardRecord["planta"];
  tempo_ms: number;
  consultas_sql: number;
  snapshots: (Omit<DashboardSnapshotRecord, "kpi_json" | "medicoes"> & {
    tendencia: string;
    kpis: DashboardKpi[];
  })[];
};

// The legacy parser first uses invariant culture, where commas are group separators.
export function parseDashboardNumber(value: string | null): number | null {
  if (value === null || value.trim() === "") return null;
  const text = value.trim();
  const invariant = /^[+-]?(?:\d[\d,]*(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/;
  if (!invariant.test(text)) return null;
  const parsed = Number(text.replaceAll(",", ""));
  return Number.isFinite(parsed) ? parsed : null;
}

export function calculateDashboardKpi(measurement: DashboardMeasurement): DashboardKpi {
  const {
    override_valor, meta_padrao, meta_periodo, tipo_periodo,
    limite_verde, limite_amarelo, ...fields
  } = measurement;
  const override = parseDashboardNumber(override_valor);
  const effective = override ?? measurement.real;
  let semaforo: DashboardKpi["semaforo"] = "VERDE";
  if (limite_verde !== null && limite_amarelo !== null) {
    if (measurement.nome === "OEE") {
      semaforo = effective >= limite_verde ? "VERDE" : effective >= limite_amarelo ? "AMARELO" : "VERMELHO";
    } else {
      semaforo = effective <= limite_verde ? "VERDE" : effective <= limite_amarelo ? "AMARELO" : "VERMELHO";
    }
  }
  return {
    ...fields,
    override_valor: override,
    valor_efetivo: effective,
    meta: parseDashboardNumber(meta_periodo) ?? meta_padrao,
    tipo_periodo: tipo_periodo?.trim() ? tipo_periodo : "DIA",
    semaforo,
  };
}

export function dashboardTrend(json: unknown, oee: number, previousOee: number | null): string {
  if (json === null || typeof json !== "object" || Array.isArray(json)) return "ESTAVEL";
  const value = "tendencia" in json ? json.tendencia : "trend" in json ? json.trend : null;
  if (typeof value === "string") return value.trim() !== "" ? value : "ESTAVEL";
  if (value === null || previousOee === null || previousOee < 0) return "ESTAVEL";
  return oee > previousOee + 0.5 ? "MELHORA" : oee < previousOee - 0.5 ? "QUEDA" : "ESTAVEL";
}
