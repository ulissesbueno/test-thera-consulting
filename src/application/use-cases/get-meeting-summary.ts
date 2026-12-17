import { performance } from "node:perf_hooks";
import type {
  MeetingIndicator,
  MeetingIndicatorRecord,
  MeetingSummaryResponse,
} from "../../domain/meeting-summary.js";
import type { MeetingSummaryRepository } from "../ports/meeting-summary-repository.js";

function parseOverride(value: string | null): number | null {
  if (value == null || value.trim() === "") return null;

  const parsed = Number(value);
  if (Number.isFinite(parsed)) return parsed;

  const localized = Number(value.replace(",", "."));
  return Number.isFinite(localized) ? localized : null;
}

function getSemaforo(indicator: MeetingIndicatorRecord, effectiveValue: number): MeetingIndicator["semaforo"] {
  if (indicator.nome === "OEE") {
    if (effectiveValue < indicator.limite_amarelo) {
      return effectiveValue >= indicator.limite_verde ? "AMARELO" : "VERMELHO";
    }
    return "VERDE";
  }

  if (effectiveValue > indicator.limite_verde) {
    return effectiveValue <= indicator.limite_amarelo ? "AMARELO" : "VERMELHO";
  }
  return "VERDE";
}

function mapIndicator(indicator: MeetingIndicatorRecord): MeetingIndicator {
  const overrideValue = parseOverride(indicator.override_valor);
  const effectiveValue = overrideValue ?? indicator.real;
  const { limite_verde: _greenLimit, limite_amarelo: _yellowLimit, ...publicIndicator } = indicator;

  return {
    ...publicIndicator,
    override_valor: overrideValue,
    valor_efetivo: effectiveValue,
    semaforo: getSemaforo(indicator, effectiveValue),
  };
}

export class GetMeetingSummary {
  constructor(private readonly meetings: MeetingSummaryRepository) {}

  async execute(meetingId: string): Promise<MeetingSummaryResponse | null> {
    const startedAt = performance.now();
    const summary = await this.meetings.getById(meetingId);
    if (summary === null) return null;

    return {
      tempo_ms: Math.round(performance.now() - startedAt),
      consultas_sql: 1,
      ...summary,
      indicadores: summary.indicadores.map(mapIndicator),
    };
  }
}