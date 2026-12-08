import { Controller, Get } from '@nestjs/common';
import {
  ObservabilidadeResumoDto,
  ObservabilidadeService,
} from './observabilidade.service';

@Controller('observabilidade')
export class ObservabilidadeController {
  constructor(private readonly observabilidade: ObservabilidadeService) {}

  @Get('resumo')
  obterResumo(): Promise<ObservabilidadeResumoDto> {
    return this.observabilidade.obterResumo();
  }
}
