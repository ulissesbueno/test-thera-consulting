import { performance } from "node:perf_hooks";
import { calculateDashboardKpi, dashboardTrend } from "../../domain/dashboard.js";
import type { DashboardResponse } from "../../domain/dashboard.js";
import type { DashboardRepository } from "../ports/dashboard-repository.js";

export class GetDashboard {
  constructor(private readonly dashboards: DashboardRepository) {}

  async execute(plantId: number, limit: number): Promise<DashboardResponse | null> {
    const startedAt = performance.now();
    const data = await this.dashboards.getByPlantId(plantId, limit);
    if (data === null) return null;
    let previousOee: number | null = null;
    const snapshots = data.snapshots.map(({ kpi_json, medicoes, ...snapshot }) => {
      const tendencia = dashboardTrend(kpi_json, snapshot.oee, previousOee);
      previousOee = snapshot.oee;
      return { ...snapshot, tendencia, kpis: medicoes.map(calculateDashboardKpi) };
    });
    return {
      planta: data.planta,
      tempo_ms: Math.round(performance.now() - startedAt),
      consultas_sql: 1,
      snapshots,
    };
  }
}
