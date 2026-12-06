export type ChamadoPrioridade = 'BAIXA' | 'MEDIA' | 'ALTA' | 'CRITICA';

export type PrioridadeProposta = ChamadoPrioridade | 'REVISAO_HUMANA';

export type ChamadoStatusFluxo =
  | 'AGUARDANDO_REVISAO'
  | 'CONFIRMADO'
  | 'CORRIGIDO'
  | 'REJEITADO';

export type OrigemAlteracao = 'IA' | 'REVISAO_HUMANA';

export type AcaoRevisao = 'CONFIRMAR' | 'CORRIGIR' | 'REJEITAR';

export type PerfilUsuario = 'SOLICITANTE' | 'ATENDENTE';

export interface FonteRagDto {
  documentoId: string;
  origem: string;
  titulo: string;
  trechoId: string;
}

export interface AnexoMetadadoDto {
  nome: string;
  mimeType: string;
}

export interface ChamadoResponseDto {
  id: string;
  textoOriginal: string;
  anexo: AnexoMetadadoDto | null;
  prioridadeProposta: PrioridadeProposta;
  justificativaProposta: string;
  revisaoHumanaObrigatoria: boolean;
  prioridadeConfirmada: ChamadoPrioridade | null;
  justificativaConfirmada: string | null;
  statusFluxo: ChamadoStatusFluxo;
  origemUltimaAlteracao: OrigemAlteracao;
  revisadoPor: string | null;
  observacaoRevisao: string | null;
  divergenciaIa: boolean;
  fontesRag: FonteRagDto[];
  modeloUtilizado: string;
  versaoPrompt: string;
  criadoEm: string;
  atualizadoEm: string;
  revisadoEm: string | null;
}

export interface ListarChamadosFiltro {
  status?: ChamadoStatusFluxo;
  prioridade?: PrioridadeProposta;
  revisaoObrigatoria?: boolean;
  pagina?: number;
  limite?: number;
}

export interface ListarChamadosResponseDto {
  itens: ChamadoResponseDto[];
  total: number;
}

export interface RevisarChamadoPayload {
  acao: AcaoRevisao;
  prioridadeConfirmada?: ChamadoPrioridade;
  justificativaConfirmada?: string;
  revisor: string;
  observacao?: string;
}

export interface ObservabilidadeResumoDto {
  totalExecucoes: number;
  taxaValidacaoOk: number;
  duracaoMediaMs: number;
  taxaDivergenciaIa: number;
  errosPorCategoria: Record<string, number>;
}

export interface RagFonteStatusDto {
  titulo: string;
  origem: string;
  quantidadeTrechos: number;
  processadoEm: string;
}

export interface RagIngestaoStatusDto {
  documentos: number;
  trechos: number;
  fontes: RagFonteStatusDto[];
}

export interface RagIngestaoResultadoDto {
  documentosProcessados: number;
  documentosIgnorados: number;
  trechosGerados: number;
  erros: string[];
}
