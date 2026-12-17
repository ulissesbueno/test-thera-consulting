import type { MeetingRepository } from "../../application/ports/meeting-repository.js";
import type { Database } from "../../database.js";
import type { MeetingFilters, MeetingListItem } from "../../domain/meeting.js";

export const LIST_MEETINGS_SQL = `
WITH filtered_meetings AS MATERIALIZED (
  SELECT
    r.id,
    r.planta_id,
    r.nivel,
    r.data_reuniao,
    r.dia_semana,
    r.inicio,
    r.fim,
    r.status,
    r.campo_timer_segundos,
    r.resumo_texto
  FROM reuniao AS r
  WHERE ($1::integer IS NULL OR r.planta_id = $1)
    AND ($2::text IS NULL OR r.nivel = $2)
    AND (
      $3::text IS NULL
      OR ($3 = 'A' AND EXTRACT(HOUR FROM r.inicio) >= 6 AND EXTRACT(HOUR FROM r.inicio) < 14)
      OR ($3 = 'B' AND EXTRACT(HOUR FROM r.inicio) >= 14 AND EXTRACT(HOUR FROM r.inicio) < 22)
      OR ($3 = 'C' AND (EXTRACT(HOUR FROM r.inicio) >= 22 OR EXTRACT(HOUR FROM r.inicio) < 6))
    )
  ORDER BY r.id ASC
  LIMIT $4::integer
),
presence_counts AS (
  SELECT
    ru.reuniao_id,
    COUNT(*)::integer AS total_participantes,
    COUNT(*) FILTER (WHERE ru.presente IS TRUE)::integer AS total_presentes
  FROM reuniao_usuario AS ru
  INNER JOIN filtered_meetings AS m ON m.id = ru.reuniao_id
  GROUP BY ru.reuniao_id
),
piap_counts AS (
  SELECT p.reuniao_id, COUNT(*)::integer AS total_piaps
  FROM piap AS p
  INNER JOIN filtered_meetings AS m ON m.id = p.reuniao_id
  GROUP BY p.reuniao_id
),
action_counts AS (
  SELECT
    pa.reuniao_id,
    COUNT(*) FILTER (
      WHERE NOT COALESCE(pa.concluido, FALSE)
        AND UPPER(COALESCE(pa.status, '')) NOT IN ('CONCLUIDO', 'CANCELADO')
    )::integer AS total_planos_abertos
  FROM plano_acao AS pa
  INNER JOIN filtered_meetings AS m ON m.id = pa.reuniao_id
  GROUP BY pa.reuniao_id
)
SELECT
  m.id,
  COALESCE(m.planta_id, 0)::integer AS planta_id,
  COALESCE(p.nome || ' (' || p.codigo || ')', 'Unidade #' || COALESCE(m.planta_id, 0)::text) AS planta_nome,
  COALESCE(m.nivel, 'N1') AS nivel,
  COALESCE(TO_CHAR(m.data_reuniao, 'YYYY-MM-DD'), '') AS data_reuniao,
  COALESCE(m.dia_semana, '') AS dia_semana,
  COALESCE(TO_CHAR(m.inicio, 'YYYY-MM-DD HH24:MI:SS'), '') AS inicio,
  COALESCE(TO_CHAR(m.fim, 'YYYY-MM-DD HH24:MI:SS'), '') AS fim,
  COALESCE(m.status, 'ABERTA') AS status,
  COALESCE(m.campo_timer_segundos, 0)::integer AS campo_timer_segundos,
  COALESCE(m.resumo_texto, '') AS resumo_texto,
  COALESCE(pc.total_participantes, 0)::integer AS total_participantes,
  COALESCE(pc.total_presentes, 0)::integer AS total_presentes,
  COALESCE(ic.total_piaps, 0)::integer AS total_piaps,
  COALESCE(ac.total_planos_abertos, 0)::integer AS total_planos_abertos
FROM filtered_meetings AS m
LEFT JOIN planta AS p ON p.id = m.planta_id
LEFT JOIN presence_counts AS pc ON pc.reuniao_id = m.id
LEFT JOIN piap_counts AS ic ON ic.reuniao_id = m.id
LEFT JOIN action_counts AS ac ON ac.reuniao_id = m.id
ORDER BY m.id ASC`;

function toNumber(value: unknown): number {
  const parsed = typeof value === "number" ? value : Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

function toText(value: unknown): string {
  return value == null ? "" : String(value);
}

export class PostgresMeetingRepository implements MeetingRepository {
  constructor(private readonly database: Database) {}

  async list(filters: MeetingFilters, limit: number): Promise<MeetingListItem[]> {
    const result = await this.database.query(LIST_MEETINGS_SQL, [
      filters.plantaId ?? null,
      filters.nivel ?? null,
      filters.turno ?? null,
      limit,
    ]);

    return result.rows.map((row) => ({
      id: toNumber(row.id),
      planta_id: toNumber(row.planta_id),
      planta_nome: toText(row.planta_nome),
      nivel: toText(row.nivel),
      data_reuniao: toText(row.data_reuniao),
      dia_semana: toText(row.dia_semana),
      inicio: toText(row.inicio),
      fim: toText(row.fim),
      status: toText(row.status),
      campo_timer_segundos: toNumber(row.campo_timer_segundos),
      resumo_texto: toText(row.resumo_texto),
      total_participantes: toNumber(row.total_participantes),
      total_presentes: toNumber(row.total_presentes),
      total_piaps: toNumber(row.total_piaps),
      total_planos_abertos: toNumber(row.total_planos_abertos),
    }));
  }
}