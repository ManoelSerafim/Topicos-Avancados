import {
  IsIn,
  IsOptional,
  IsString,
  Length,
} from 'class-validator';

import type {
  AcaoRevisao,
  ChamadoPrioridade,
} from '../../types/types';

export class RevisarChamadoDto {
  @IsIn(['CONFIRMAR', 'CORRIGIR', 'REJEITAR'])
  acao!: AcaoRevisao;

  @IsOptional()
  @IsIn(['BAIXA', 'MEDIA', 'ALTA', 'CRITICA'])
  prioridadeConfirmada?: ChamadoPrioridade;

  @IsOptional()
  @IsString()
  justificativaConfirmada?: string;

  @IsString()
  @Length(2, 120)
  revisor!: string;

  @IsOptional()
  @IsString()
  observacao?: string;
}