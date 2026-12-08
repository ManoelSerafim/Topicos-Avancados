import { Transform, Type } from 'class-transformer';
import {
  IsBoolean,
  IsEnum,
  IsInt,
  IsOptional,
  Max,
  Min,
} from 'class-validator';

import {
  type ChamadoStatusFluxo,
  type PrioridadeProposta,
} from '../../types/types';

export class ListarChamadosDto {
  @IsOptional()
  @IsEnum({
    AGUARDANDO_REVISAO: 'AGUARDANDO_REVISAO',
    CONFIRMADO: 'CONFIRMADO',
    CORRIGIDO: 'CORRIGIDO',
    REJEITADO: 'REJEITADO',
  })
  status?: ChamadoStatusFluxo;

  @IsOptional()
  @IsEnum({
    BAIXA: 'BAIXA',
    MEDIA: 'MEDIA',
    ALTA: 'ALTA',
    CRITICA: 'CRITICA',
    REVISAO_HUMANA: 'REVISAO_HUMANA',
  })
  prioridade?: PrioridadeProposta;

  @IsOptional()
  @Transform(({ value }) => {
    if (value === 'true') return true;
    if (value === 'false') return false;
    return value;
  })
  @IsBoolean()
  revisaoObrigatoria?: boolean;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  pagina: number = 1;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(50)
  limite: number = 20;
}