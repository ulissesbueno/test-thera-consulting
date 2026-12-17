import type { MeetingSummaryRepository } from "../../application/ports/meeting-summary-repository.js";
import type { Database } from "../../database.js";
import type { MeetingSummaryRecord } from "../../domain/meeting-summary.js";

export const GET_MEETING_SUMMARY_SQL = `
SELECT
  jsonb_build_object(
    'id', r.id,
    'planta_id', COALESCE(r.planta_id, 0),
    'planta', CASE
      WHEN p.id IS NULL THEN NULL
      ELSE jsonb_build_object('nome', p.nome, 'codigo', p.codigo)
    END,
    'nivel', COALESCE(r.nivel, 'N1'),
    'data_reuniao', COALESCE(TO_CHAR(r.data_reuniao, 'YYYY-MM-DD'), ''),
    'dia_semana', COALESCE(r.dia_semana, ''),
    'inicio', COALESCE(TO_CHAR(r.inicio, 'YYYY-MM-DD HH24:MI:SS'), ''),
    'fim', COALESCE(TO_CHAR(r.fim, 'YYYY-MM-DD HH24:MI:SS'), ''),
    'status', COALESCE(r.status, ''),
    'campo_timer_segundos', COALESCE(r.campo_timer_segundos, 0),
    'resumo_texto', COALESCE(r.resumo_texto, '')
  ) AS reuniao,
  COALESCE((
    SELECT jsonb_agg(jsonb_build_object(
      'pessoa_id', ru.pessoa_id,
      'nome', COALESCE(pessoa.nome, 'Desconhecido'),
      'email', pessoa.email,
      'cargo', pessoa.cargo,
      'presente', COALESCE(ru.presente, FALSE),
      'papel', COALESCE(ru.papel, 'PARTICIPANTE')
    ) ORDER BY ru.pessoa_id)
    FROM reuniao_usuario AS ru
    LEFT JOIN pessoa ON pessoa.id = ru.pessoa_id
    WHERE ru.reuniao_id = r.id
  ), '[]'::jsonb) AS participantes,
  COALESCE((
    SELECT jsonb_agg(jsonb_build_object(
      'pilar_id', rp.pilar_id,
      'descricao', COALESCE(pilar.descricao, 'Pilar'),
      'ordem', COALESCE(pilar.ordem, 0),
      'timer_segundos', COALESCE(rp.timer_segundos, 0),
      'observacao', COALESCE(rp.observacao, '')
    ) ORDER BY COALESCE(pilar.ordem, 0), rp.pilar_id)
    FROM reuniao_pilar AS rp
    LEFT JOIN pilar ON pilar.id = rp.pilar_id
    WHERE rp.reuniao_id = r.id
  ), '[]'::jsonb) AS pilares,
  COALESCE((
    SELECT SUM(COALESCE(rp.timer_segundos, 0))::integer
    FROM reuniao_pilar AS rp
    WHERE rp.reuniao_id = r.id
  ), 0)::integer AS tempo_total_pilares_segundos,
  COALESCE((
    SELECT jsonb_agg(jsonb_build_object(
      'id', iv.id,
      'indicador_id', COALESCE(iv.indicador_id, 0),
      'nome', COALESCE(ind.nome, 'KPI'),
      'unidade', COALESCE(ind.unidade, '%'),
      'periodo', COALESCE(TO_CHAR(iv.periodo, 'YYYY-MM-DD'), ''),
      'real', COALESCE(iv.real, 0),
      'acumulado', COALESCE(iv.acumulado, 0),
      'override_valor', iv.override_valor,
      'origem', COALESCE(iv.origem, 'SISTEMA'),
      'limite_verde', COALESCE(ind.limite_verde, 0),
      'limite_amarelo', COALESCE(ind.limite_amarelo, 0)
    ) ORDER BY iv.id)
    FROM indicador_valor AS iv
    LEFT JOIN indicador AS ind ON ind.id = iv.indicador_id
    WHERE iv.reuniao_id = r.id
  ), '[]'::jsonb) AS indicadores,
  COALESCE((
    SELECT jsonb_agg(jsonb_build_object(
      'id', pa.id,
      'dono', CASE
        WHEN dono.id IS NULL THEN NULL
        ELSE jsonb_build_object('id', dono.id, 'nome', dono.nome, 'cargo', dono.cargo)
      END,
      'descricao', COALESCE(pa.descricao, ''),
      'prazo', COALESCE(TO_CHAR(pa.prazo, 'YYYY-MM-DD'), ''),
      'status', COALESCE(pa.status, ''),
      'semaforo', COALESCE(pa.semaforo, ''),
      'concluido', COALESCE(pa.concluido, FALSE),
      'comentarios', COALESCE((
        SELECT jsonb_agg(jsonb_build_object(
          'texto', comentario.texto,
          'criado_em', COALESCE(TO_CHAR(comentario.criado_em, 'YYYY-MM-DD HH24:MI:SS'), '')
        ) ORDER BY comentario.id)
        FROM comentario
        WHERE comentario.entidade_tipo = 'PLANO'
          AND comentario.entidade_id = pa.id
      ), '[]'::jsonb)
    ) ORDER BY pa.id)
    FROM plano_acao AS pa
    LEFT JOIN pessoa AS dono ON dono.id = pa.dono_id
    WHERE pa.reuniao_id = r.id
  ), '[]'::jsonb) AS planos_acao,
  COALESCE((
    SELECT jsonb_agg(jsonb_build_object(
      'id', piap.id,
      'criado_por_id', COALESCE(piap.criado_por, 0),
      'problema', piap.problema,
      'impacto', piap.impacto,
      'acao_imediata', piap.acao_imediata,
      'top3', COALESCE(piap.top3, FALSE),
      'go_and_see', COALESCE(piap.go_and_see, FALSE),
      'suporte_solicitado', COALESCE(piap.suporte_solicitado, FALSE),
      'status', piap.status,
      'criado_em', COALESCE(TO_CHAR(piap.criado_em, 'YYYY-MM-DD HH24:MI:SS'), ''),
      'escalonamentos', COALESCE((
        SELECT jsonb_agg(jsonb_build_object(
          'id', esc.id,
          'nivel_origem', COALESCE(esc.nivel_origem, ''),
          'nivel_destino', COALESCE(esc.nivel_destino, ''),
          'campo_escalonado_id', esc.campo_escalonado_id,
          'motivo', COALESCE(esc.motivo, '')
        ) ORDER BY esc.id)
        FROM escalonamento AS esc
        WHERE esc.piap_id = piap.id
      ), '[]'::jsonb)
    ) ORDER BY piap.id)
    FROM piap
    WHERE piap.reuniao_id = r.id
  ), '[]'::jsonb) AS piaps,
  COALESCE((
    SELECT jsonb_agg(jsonb_build_object(
      'id', comentario.id,
      'autor', COALESCE(pessoa.nome, 'N/A'),
      'texto', comentario.texto,
      'criado_em', COALESCE(TO_CHAR(comentario.criado_em, 'YYYY-MM-DD HH24:MI:SS'), '')
    ) ORDER BY comentario.id)
    FROM comentario
    LEFT JOIN pessoa ON pessoa.id = comentario.pessoa_id
    WHERE comentario.entidade_tipo = 'REUNIAO'
      AND comentario.entidade_id = r.id
  ), '[]'::jsonb) AS comentarios
FROM reuniao AS r
LEFT JOIN planta AS p ON p.id = r.planta_id
WHERE r.id = $1::bigint`;

function parseJsonObject(value: unknown): Record<string, unknown> | null {
  const parsed = typeof value === "string" ? JSON.parse(value) as unknown : value;
  return parsed !== null && typeof parsed === "object" && !Array.isArray(parsed)
    ? parsed as Record<string, unknown>
    : null;
}

function parseJsonArray(value: unknown): Record<string, unknown>[] {
  const parsed = typeof value === "string" ? JSON.parse(value) as unknown : value;
  return Array.isArray(parsed)
    ? parsed.filter((item): item is Record<string, unknown> =>
        item !== null && typeof item === "object" && !Array.isArray(item))
    : [];
}

export class PostgresMeetingSummaryRepository implements MeetingSummaryRepository {
  constructor(private readonly database: Database) {}

  async getById(meetingId: string): Promise<MeetingSummaryRecord | null> {
    const result = await this.database.query(GET_MEETING_SUMMARY_SQL, [meetingId]);
    const row = result.rows[0];
    const meeting = row === undefined ? null : parseJsonObject(row.reuniao);

    if (row === undefined || meeting === null) return null;

    return {
      reuniao: meeting as MeetingSummaryRecord["reuniao"],
      tempo_total_pilares_segundos: Number(row.tempo_total_pilares_segundos) || 0,
      participantes: parseJsonArray(row.participantes) as MeetingSummaryRecord["participantes"],
      pilares: parseJsonArray(row.pilares) as MeetingSummaryRecord["pilares"],
      indicadores: parseJsonArray(row.indicadores) as MeetingSummaryRecord["indicadores"],
      planos_acao: parseJsonArray(row.planos_acao) as MeetingSummaryRecord["planos_acao"],
      piaps: parseJsonArray(row.piaps) as MeetingSummaryRecord["piaps"],
      comentarios: parseJsonArray(row.comentarios) as MeetingSummaryRecord["comentarios"],
    };
  }
}