import {
  PrioridadeProposta,
  ChamadoStatusFluxo,
  OrigemAlteracao,
  FonteRagDto,
  ChamadoPrioridade,
} from '../../types/types';
export class ChamadoResponseDto {
  id!: string;

  textoOriginal!: string;

  anexo!: {
    nome: string;
    mimeType: string;
  } | null;

  prioridadeProposta!: PrioridadeProposta;

  justificativaProposta!: string;

  revisaoHumanaObrigatoria!: boolean;

  prioridadeConfirmada!: ChamadoPrioridade | null;

  justificativaConfirmada!: string | null;

  statusFluxo!: ChamadoStatusFluxo;

  origemUltimaAlteracao!: OrigemAlteracao;

  revisadoPor!: string | null;

  observacaoRevisao!: string | null;

  divergenciaIa!: boolean;

  fontesRag!: FonteRagDto[];

  modeloUtilizado!: string;

  versaoPrompt!: string;

  criadoEm!: Date;

  atualizadoEm!: Date;

  revisadoEm!: Date | null;
}