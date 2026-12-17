import type { DashboardRepository } from "../../application/ports/dashboard-repository.js";
import type { Database } from "../../database.js";
import type { DashboardRecord } from "../../domain/dashboard.js";

export const GET_DASHBOARD_SQL = `
SELECT jsonb_build_object('id', p.id, 'nome', p.nome, 'codigo', p.codigo) AS planta,
  COALESCE((
    SELECT jsonb_agg(jsonb_build_object(
      'id', s.id, 'planta_id', COALESCE(s.planta_id, 0),
      'periodo', COALESCE(to_char(s.periodo, 'YYYY-MM-DD'), ''),
      'delay', COALESCE(s.delay, 0), 'speed_loss', COALESCE(s.speed_loss, 0),
      'waste', COALESCE(s.waste, 0), 'oee', COALESCE(s.oee, 0),
      'kpi_json', s.kpi_json, 'recalculado', COALESCE(s.recalculado, false),
      'medicoes', COALESCE((
        SELECT jsonb_agg(jsonb_build_object(
          'medicao_id', m.id, 'indicador_id', COALESCE(m.indicador_id, 0),
          'nome', COALESCE(i.nome, 'Desconhecido'), 'unidade', COALESCE(i.unidade, '%'),
          'real', COALESCE(m.real, 0), 'acumulado', COALESCE(m.acumulado, 0),
          'override_valor', m.override_valor, 'origem', COALESCE(m.origem, 'SISTEMA'),
          'meta_padrao', COALESCE(i.meta, 0), 'meta_periodo', meta.valor,
          'tipo_periodo', meta.tipo_periodo,
          'limite_verde', CASE WHEN i.id IS NULL THEN NULL ELSE COALESCE(i.limite_verde, 0) END,
          'limite_amarelo', CASE WHEN i.id IS NULL THEN NULL ELSE COALESCE(i.limite_amarelo, 0) END
        ) ORDER BY m.id)
        FROM (
          SELECT * FROM indicador_valor iv
          WHERE iv.planta_id = p.id AND iv.periodo = s.periodo
          ORDER BY iv.id LIMIT 8
        ) m
        LEFT JOIN indicador i ON i.id = m.indicador_id
        LEFT JOIN LATERAL (
          SELECT mi.valor, mi.tipo_periodo FROM meta_indicador mi
          WHERE mi.planta_id = p.id AND mi.indicador_id = m.indicador_id AND mi.periodo = s.periodo
          ORDER BY mi.id LIMIT 1
        ) meta ON true
      ), '[]'::jsonb)
    ) ORDER BY s.periodo DESC, s.id DESC)
    FROM (
      SELECT * FROM dashboard_snapshot ds
      WHERE ds.planta_id = p.id
      ORDER BY ds.periodo DESC, ds.id DESC LIMIT $2::integer
    ) s
  ), '[]'::jsonb) AS snapshots
FROM planta p WHERE p.id = $1::integer`;

export class PostgresDashboardRepository implements DashboardRepository {
  constructor(private readonly database: Database) {}

  async getByPlantId(plantId: number, limit: number): Promise<DashboardRecord | null> {
    const result = await this.database.query(GET_DASHBOARD_SQL, [plantId, limit]);
    const row = result.rows[0];
    if (row === undefined) return null;
    return {
      planta: row.planta as DashboardRecord["planta"],
      snapshots: row.snapshots as DashboardRecord["snapshots"],
    };
  }
}
