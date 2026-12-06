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