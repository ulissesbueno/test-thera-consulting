import type { MeetingFilters, MeetingListItem } from "../../domain/meeting.js";

export interface MeetingRepository {
  list(filters: MeetingFilters, limit: number): Promise<MeetingListItem[]>;
}