import type {
  EscalationFilters,
  EscalationListItem,
  PiapFilters,
  PiapListItem,
} from "../../domain/occurrence.js";

export interface OccurrenceRepository {
  listPiaps(filters: PiapFilters, limit: number): Promise<PiapListItem[]>;
  listEscalations(filters: EscalationFilters, limit: number): Promise<EscalationListItem[]>;
}
