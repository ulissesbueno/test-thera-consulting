export type MeetingPlant = {
  nome: string;
  codigo: string;
};

export type MeetingSummaryMeeting = {
  id: number;
  planta_id: number;
  planta: MeetingPlant | null;
  nivel: string;
  data_reuniao: string;
  dia_semana: string;
  inicio: string;
  fim: string;
  status: string;
  campo_timer_segundos: number;
  resumo_texto: string;
};

export type MeetingParticipant = {
  pessoa_id: number;
  nome: string;
  email: string | null;
  cargo: string | null;
  presente: boolean;
  papel: string;
};

export type MeetingPillar = {
  pilar_id: number;
  descricao: string;
  ordem: number;
  timer_segundos: number;
  observacao: string;
};

export type MeetingIndicatorRecord = {
  id: number;
  indicador_id: number;
  nome: string;
  unidade: string;
  periodo: string;
  real: number;
  acumulado: number;
  override_valor: string | null;
  origem: string;
  limite_verde: number;
  limite_amarelo: number;
};

export type MeetingIndicator = Omit<MeetingIndicatorRecord, "limite_verde" | "limite_amarelo" | "override_valor"> & {
  override_valor: number | null;
  valor_efetivo: number;
  semaforo: "VERDE" | "AMARELO" | "VERMELHO";
};

export type MeetingActionComment = {
  texto: string | null;
  criado_em: string;
};

export type MeetingActionOwner = {
  id: number;
  nome: string;
  cargo: string | null;
};

export type MeetingActionPlan = {
  id: number;
  dono: MeetingActionOwner | null;
  descricao: string;
  prazo: string;
  status: string;
  semaforo: string;
  concluido: boolean;
  comentarios: MeetingActionComment[];
};

export type MeetingEscalation = {
  id: number;
  nivel_origem: string;
  nivel_destino: string;
  campo_escalonado_id: number | null;
  motivo: string;
};

export type MeetingPiap = {
  id: number;
  criado_por_id: number;
  problema: string | null;
  impacto: string | null;
  acao_imediata: string | null;
  top3: boolean;
  go_and_see: boolean;
  suporte_solicitado: boolean;
  status: string | null;
  criado_em: string;
  escalonamentos: MeetingEscalation[];
};

export type MeetingComment = {
  id: number;
  autor: string;
  texto: string | null;
  criado_em: string;
};

export type MeetingSummaryRecord = {
  reuniao: MeetingSummaryMeeting;
  tempo_total_pilares_segundos: number;
  participantes: MeetingParticipant[];
  pilares: MeetingPillar[];
  indicadores: MeetingIndicatorRecord[];
  planos_acao: MeetingActionPlan[];
  piaps: MeetingPiap[];
  comentarios: MeetingComment[];
};

export type MeetingSummaryResponse = {
  tempo_ms: number;
  consultas_sql: number;
  reuniao: MeetingSummaryMeeting;
  tempo_total_pilares_segundos: number;
  participantes: MeetingParticipant[];
  pilares: MeetingPillar[];
  indicadores: MeetingIndicator[];
  planos_acao: MeetingActionPlan[];
  piaps: MeetingPiap[];
  comentarios: MeetingComment[];
};