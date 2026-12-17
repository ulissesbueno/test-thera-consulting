-- Consultas de dashboard, resumo de reunião e relacionamentos das listagens.
CREATE INDEX IF NOT EXISTS idx_dashboard_snapshot_planta_periodo_id
  ON dashboard_snapshot (planta_id, periodo DESC, id DESC);
CREATE INDEX IF NOT EXISTS idx_indicador_valor_planta_periodo_id
  ON indicador_valor (planta_id, periodo, id);
CREATE INDEX IF NOT EXISTS idx_indicador_valor_reuniao_id
  ON indicador_valor (reuniao_id, id);
CREATE INDEX IF NOT EXISTS idx_meta_indicador_planta_indicador_periodo_id
  ON meta_indicador (planta_id, indicador_id, periodo, id);
CREATE INDEX IF NOT EXISTS idx_plano_acao_reuniao_id
  ON plano_acao (reuniao_id, id);
CREATE INDEX IF NOT EXISTS idx_piap_reuniao_id
  ON piap (reuniao_id, id);
CREATE INDEX IF NOT EXISTS idx_escalonamento_piap_id
  ON escalonamento (piap_id, id);
CREATE INDEX IF NOT EXISTS idx_comentario_entidade_id
  ON comentario (entidade_tipo, entidade_id, id);
