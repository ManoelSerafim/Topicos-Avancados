import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ChamadoEntity } from '../chamados/entities/chamado.entity';
import { IaExecucaoEntity } from '../chamados/entities/ia-execucao.entity';
import { ObservabilidadeController } from './observabilidade.controller';
import { ObservabilidadeService } from './observabilidade.service';

@Module({
  imports: [TypeOrmModule.forFeature([ChamadoEntity, IaExecucaoEntity])],
  controllers: [ObservabilidadeController],
  providers: [ObservabilidadeService],
})
export class ObservabilidadeModule {}
