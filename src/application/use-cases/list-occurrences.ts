import { performance } from "node:perf_hooks";
import type {
  EscalationFilters,
  EscalationListItem,
  ListResponse,
  PiapFilters,
  PiapListItem,
} from "../../domain/occurrence.js";
import type { OccurrenceRepository } from "../ports/occurrence-repository.js";

async function list<T>(query: () => Promise<T[]>): Promise<ListResponse<T>> {
  const startedAt = performance.now();
  const items = await query();
  return {
    total: items.length,
    tempo_ms: Math.round(performance.now() - startedAt),
    consultas_sql: 1,
    itens: items,
  };
}

export class ListOccurrences {
  constructor(private readonly repository: OccurrenceRepository) {}

  piaps(filters: PiapFilters): Promise<ListResponse<PiapListItem>> {
    return list(() => this.repository.listPiaps(filters, 12));
  }

  escalations(filters: EscalationFilters): Promise<ListResponse<EscalationListItem>> {
    return list(() => this.repository.listEscalations(filters, 15));
  }
}
