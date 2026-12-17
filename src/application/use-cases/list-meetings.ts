import { performance } from "node:perf_hooks";
import type { MeetingFilters, MeetingListResponse } from "../../domain/meeting.js";
import type { MeetingRepository } from "../ports/meeting-repository.js";

export const DEFAULT_MEETING_LIMIT = 12;

export class ListMeetings {
  constructor(private readonly meetings: MeetingRepository) {}

  async execute(filters: MeetingFilters): Promise<MeetingListResponse> {
    const startedAt = performance.now();
    const items = await this.meetings.list(filters, DEFAULT_MEETING_LIMIT);

    return {
      total: items.length,
      tempo_ms: Math.round(performance.now() - startedAt),
      consultas_sql: 1,
      itens: items,
    };
  }
}