import type { OccurrenceRepository } from "../../application/ports/occurrence-repository.js";
import type { Database } from "../../database.js";
import type {
  EscalationFilters,
  EscalationListItem,
  PiapFilters,
  PiapListItem,
} from "../../domain/occurrence.js";

export const LIST_PIAPS_SQL = `
WITH selected AS MATERIALIZED (
  SELECT * FROM piap
  WHERE ($1::text IS NULL OR UPPER(status) = $1)
    AND ($2::boolean IS NULL OR top3 = $2)
  ORDER BY id LIMIT $3::integer
),
escalations AS (
  SELECT e.piap_id, jsonb_agg(jsonb_build_object(
    'id', e.id, 'nivel_origem', COALESCE(e.nivel_origem, 'N1'),
    'nivel_destino', COALESCE(e.nivel_destino, 'N2'),
    'campo_escalonado_id', e.campo_escalonado_id,
    'motivo', COALESCE(e.motivo, ''),
    'criado_em', COALESCE(TO_CHAR(e.criado_em, 'YYYY-MM-DD HH24:MI:SS'), '')
  ) ORDER BY e.id) AS items
  FROM escalonamento e JOIN selected p ON p.id = e.piap_id
  GROUP BY e.piap_id
),
ranked_comments AS (
  SELECT c.*, ROW_NUMBER() OVER (
    PARTITION BY c.entidade_id ORDER BY c.criado_em DESC, c.id DESC
  ) AS rank
  FROM comentario c JOIN selected p ON p.id = c.entidade_id
  WHERE c.entidade_tipo = 'PIAP'
),
comments AS (
  SELECT c.entidade_id, jsonb_agg(jsonb_build_object(
    'id', c.id, 'autor', COALESCE(pessoa.nome, 'N/A'), 'texto', c.texto,
    'criado_em', COALESCE(TO_CHAR(c.criado_em, 'YYYY-MM-DD HH24:MI:SS'), '')
  ) ORDER BY c.criado_em DESC, c.id DESC) AS items
  FROM ranked_comments c LEFT JOIN pessoa ON pessoa.id = c.pessoa_id
  WHERE c.rank <= 5
  GROUP BY c.entidade_id
)
SELECT jsonb_build_object(
  'id', p.id,
  'planta_id', COALESCE(p.planta_id, 0),
  'reuniao_id', COALESCE(p.reuniao_id, 0),
  'criado_por', CASE WHEN autor.id IS NULL THEN NULL ELSE
    jsonb_build_object('id', autor.id, 'nome', autor.nome, 'cargo', autor.cargo) END,
  'problema', COALESCE(p.problema, ''),
  'impacto', COALESCE(p.impacto, ''),
  'acao_imediata', COALESCE(p.acao_imediata, ''),
  'top3', COALESCE(p.top3, FALSE),
  'go_and_see', COALESCE(p.go_and_see, FALSE),
  'suporte_solicitado', COALESCE(p.suporte_solicitado, FALSE),
  'status', COALESCE(p.status, ''),
  'criado_em', COALESCE(TO_CHAR(p.criado_em, 'YYYY-MM-DD HH24:MI:SS'), ''),
  'escalonamentos', COALESCE(escalations.items, '[]'::jsonb),
  'comentarios', COALESCE(comments.items, '[]'::jsonb)
) AS item
FROM selected p
LEFT JOIN pessoa autor ON autor.id = p.criado_por
LEFT JOIN escalations ON escalations.piap_id = p.id
LEFT JOIN comments ON comments.entidade_id = p.id
ORDER BY p.id`;

export const LIST_ESCALATIONS_SQL = `
WITH selected AS MATERIALIZED (
  SELECT * FROM escalonamento
  WHERE ($1::text IS NULL OR nivel_origem = $1)
    AND ($2::text IS NULL OR nivel_destino = $2)
  ORDER BY id LIMIT $3::integer
)
SELECT jsonb_build_object(
  'id', e.id,
  'piap_id', COALESCE(e.piap_id, 0),
  'nivel_origem', COALESCE(e.nivel_origem, ''),
  'nivel_destino', COALESCE(e.nivel_destino, ''),
  'campo_escalonado_id', e.campo_escalonado_id,
  'escalonamento_anterior', CASE WHEN anterior.id IS NULL THEN NULL ELSE
    jsonb_build_object('id', anterior.id, 'nivel_origem', anterior.nivel_origem,
      'nivel_destino', anterior.nivel_destino) END,
  'motivo', COALESCE(e.motivo, ''),
  'criado_em', COALESCE(TO_CHAR(e.criado_em, 'YYYY-MM-DD HH24:MI:SS'), ''),
  'piap_resumo', CASE WHEN p.id IS NULL THEN NULL ELSE
    jsonb_build_object('problema', p.problema, 'status', p.status,
      'planta_id', COALESCE(p.planta_id, 0)) END
) AS item
FROM selected e
LEFT JOIN piap p ON p.id = e.piap_id
LEFT JOIN escalonamento anterior ON anterior.id = e.campo_escalonado_id
  AND e.campo_escalonado_id > 0
ORDER BY e.id`;

function readItem<T>(item: unknown): T {
  if (item === null || typeof item !== "object" || Array.isArray(item)) {
    throw new Error("Invalid occurrence database result");
  }
  return item as T;
}

export class PostgresOccurrenceRepository implements OccurrenceRepository {
  constructor(private readonly database: Database) {}

  async listPiaps(filters: PiapFilters, limit: number): Promise<PiapListItem[]> {
    const result = await this.database.query(LIST_PIAPS_SQL, [
      filters.status ?? null, filters.top3 ?? null, limit,
    ]);
    return result.rows.map((row) => readItem<PiapListItem>(row.item));
  }

  async listEscalations(filters: EscalationFilters, limit: number): Promise<EscalationListItem[]> {
    const result = await this.database.query(LIST_ESCALATIONS_SQL, [
      filters.nivelOrigem ?? null, filters.nivelDestino ?? null, limit,
    ]);
    return result.rows.map((row) => readItem<EscalationListItem>(row.item));
  }
}
