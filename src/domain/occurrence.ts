import type { MeetingComment, MeetingEscalation } from "./meeting-summary.js";

export type PiapFilters = {
  status?: string;
  top3?: boolean;
};

export type EscalationFilters = {
  nivelOrigem?: string;
  nivelDestino?: string;
};

export type PiapListItem = {
  id: number;
  planta_id: number;
  reuniao_id: number;
  criado_por: { id: number; nome: string; cargo: string | null } | null;
  problema: string;
  impacto: string;
  acao_imediata: string;
  top3: boolean;
  go_and_see: boolean;
  suporte_solicitado: boolean;
  status: string;
  criado_em: string;
  escalonamentos: (MeetingEscalation & { criado_em: string })[];
  comentarios: MeetingComment[];
};

export type EscalationListItem = MeetingEscalation & {
  piap_id: number;
  escalonamento_anterior: {
    id: number;
    nivel_origem: string | null;
    nivel_destino: string | null;
  } | null;
  criado_em: string;
  piap_resumo: { problema: string | null; status: string | null; planta_id: number } | null;
};

export type ListResponse<T> = {
  total: number;
  tempo_ms: number;
  consultas_sql: number;
  itens: T[];
};
