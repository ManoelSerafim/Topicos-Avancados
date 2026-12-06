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

export interface DocumentoCatalogado {
  id: string;
  titulo: string;
  origem: string;
  extensao: '.txt' | '.md';
  checksum: string;
  processadoEm: string;
  quantidadeTrechos: number;
}

export interface TrechoDocumento {
  id: string;
  documentoId: string;
  ordem: number;
  texto: string;
  origem: string;
  titulo: string;
}

export interface ResultadoIngestao {
  documentosProcessados: number;
  documentosIgnorados: number;
  trechosGerados: number;
  erros: Array<{
    origem: string;
    mensagem: string;
  }>;
}