import { Module } from '@nestjs/common';
import { ChamadosService } from './chamados.service';
import { ChamadosController } from './chamados.controller';
import { IaModule } from 'src/ia/ia.module';
import { AvaliadorClassificacaoService } from './avaliacao/avaliador-classificacao.service';
// import { AvaliadorPrioridadeService } from '../../../avaliacao-prioridade/avaliador-prioridade.service';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ChamadoEntity } from './entities/chamado.entity';
import { IaExecucaoEntity } from './entities/ia-execucao.entity';
import { PerfilAtendenteGuard } from '../common/guards/perfil-atendente.guard';

@Module({
  imports: [IaModule, TypeOrmModule.forFeature([ChamadoEntity, IaExecucaoEntity])],
  controllers: [ChamadosController],
  providers: [
    ChamadosService,
    AvaliadorClassificacaoService,
    // AvaliadorPrioridadeService,
    PerfilAtendenteGuard,
  ],
  exports: [AvaliadorClassificacaoService, // AvaliadorPrioridadeService
  ],
})
export class ChamadosModule {}
