import type { DashboardRecord } from "../../domain/dashboard.js";

export interface DashboardRepository {
  getByPlantId(plantId: number, limit: number): Promise<DashboardRecord | null>;
}
