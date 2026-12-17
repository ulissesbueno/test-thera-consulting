export type MeetingShift = "A" | "B" | "C";

export type MeetingFilters = {
  plantaId?: number;
  nivel?: `N${1 | 2 | 3 | 4 | 5}`;
  turno?: MeetingShift;
};

export type MeetingListItem = {
  id: number;
  planta_id: number;
  planta_nome: string;
  nivel: string;
  data_reuniao: string;
  dia_semana: string;
  inicio: string;
  fim: string;
  status: string;
  campo_timer_segundos: number;
  resumo_texto: string;
  total_participantes: number;
  total_presentes: number;
  total_piaps: number;
  total_planos_abertos: number;
};

export type MeetingListResponse = {
  total: number;
  tempo_ms: number;
  consultas_sql: number;
  itens: MeetingListItem[];
};