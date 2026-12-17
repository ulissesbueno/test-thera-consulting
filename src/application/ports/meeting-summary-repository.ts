import type { MeetingSummaryRecord } from "../../domain/meeting-summary.js";

export interface MeetingSummaryRepository {
  getById(meetingId: string): Promise<MeetingSummaryRecord | null>;
}