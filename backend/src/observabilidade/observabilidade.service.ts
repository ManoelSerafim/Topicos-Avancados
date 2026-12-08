import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { ChamadoEntity } from '../chamados/entities/chamado.entity';
import { IaExecucaoEntity } from '../chamados/entities/ia-execucao.entity';

export interface ObservabilidadeResumoDto {
  totalExecucoes: number;
  taxaValidacaoOk: number;
  duracaoMediaMs: number;
  taxaDivergenciaIa: number;
  errosPorCategoria: Record<string, number>;
}

@Injectable()
export class ObservabilidadeService {
  constructor(
    @InjectRepository(IaExecucaoEntity)
    private readonly iaExecucaoRepository: Repository<IaExecucaoEntity>,
    @InjectRepository(ChamadoEntity)
    private readonly chamadoRepository: Repository<ChamadoEntity>,
  ) {}

  async obterResumo(): Promise<ObservabilidadeResumoDto> {
    try {
      const [execucoes, chamados] = await Promise.all([
        this.iaExecucaoRepository.find({
          select: {
            validacaoOk: true,
            duracaoMs: true,
            categoriaErro: true,
          },
        }),
        this.chamadoRepository.find({
          select: {
            statusFluxo: true,
            divergenciaIa: true,
          },
        }),
      ]);

      const totalExecucoes = execucoes.length;
      const validacoesOk = execucoes.filter((item) => item.validacaoOk).length;
      const somaDuracao = execucoes.reduce(
        (acc, item) => acc + (Number(item.duracaoMs) || 0),
        0,
      );

      const errosPorCategoria: Record<string, number> = {};
      for (const item of execucoes) {
        if (item.categoriaErro) {
          errosPorCategoria[item.categoriaErro] =
            (errosPorCategoria[item.categoriaErro] ?? 0) + 1;
        }
      }

      const chamadosRevisados = chamados.filter(
        (item) => item.statusFluxo !== 'AGUARDANDO_REVISAO',
      );
      const divergencias = chamadosRevisados.filter(
        (item) => item.divergenciaIa,
      ).length;

      return {
        totalExecucoes,
        taxaValidacaoOk: totalExecucoes > 0 ? validacoesOk / totalExecucoes : 0,
        duracaoMediaMs:
          totalExecucoes > 0 ? Math.round(somaDuracao / totalExecucoes) : 0,
        taxaDivergenciaIa:
          chamadosRevisados.length > 0
            ? divergencias / chamadosRevisados.length
            : 0,
        errosPorCategoria,
      };
    } catch (error) {
      throw new ServiceUnavailableException(
        'Serviço de observabilidade temporariamente indisponível',
        { cause: error },
      );
    }
  }
}
