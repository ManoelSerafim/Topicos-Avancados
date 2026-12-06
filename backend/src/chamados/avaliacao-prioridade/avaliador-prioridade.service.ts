import { Injectable } from '@nestjs/common';
import { ChamadosService } from '../chamados.service';
import { isChamadoPrioridade } from '../domain/chamado-prioridade';
import {
  CASOS_AVALIACAO_PRIORIDADE,
  type CasoAvaliacaoPrioridade,
  type PrioridadeAvaliada,
  type TipoCasoPrioridade,
} from './casos-avaliacao-prioridade';

export interface ResultadoAvaliacaoPrioridade extends CasoAvaliacaoPrioridade {
  obtido: PrioridadeAvaliada | null;
  justificativaObtida: string | null;
  formatoValido: boolean;
  justificativaValida: boolean;
  prioridadeCompativel: boolean;
  correto: boolean;
  duracaoMs: number;
  erro: string | null;
}

export interface ResumoPorTipoPrioridade {
  total: number;
  corretos: number;
  acuracia: number;
}

export interface RelatorioAvaliacaoPrioridade {
  modelo: string;
  executadoEm: string;
  total: number;
  corretos: number;
  acuracia: number;
  conformidadeFormato: number;
  taxaJustificativaValida: number;
  latenciaMediaMs: number;
  acuraciaPorTipo: Record<TipoCasoPrioridade, ResumoPorTipoPrioridade>;
  resultados: ResultadoAvaliacaoPrioridade[];
}

interface RespostaPriorizacaoFlexivel {
  prioridade?: unknown;
  prioridadeProposta?: unknown;
  justificativa?: unknown;
  justificativaProposta?: unknown;
  modelo?: unknown;
  modeloUtilizado?: unknown;
}

const TAMANHO_MINIMO_JUSTIFICATIVA = 10;

function isPrioridadeValida(valor: unknown): valor is PrioridadeAvaliada {
  return (
    typeof valor === 'string' &&
    (isChamadoPrioridade(valor) || valor === 'REVISAO_HUMANA')
  );
}

@Injectable()
export class AvaliadorPrioridadeService {
  constructor(private readonly chamados: ChamadosService) {}

  async executar(
    casos: CasoAvaliacaoPrioridade[] = CASOS_AVALIACAO_PRIORIDADE,
  ): Promise<RelatorioAvaliacaoPrioridade> {
    const resultados: ResultadoAvaliacaoPrioridade[] = [];
    let modeloDetectado = process.env.OLLAMA_MODEL ?? 'não informado';

    for (const caso of casos) {
      const inicio = performance.now();

      try {
        const respostaRaw = (await this.chamados.priorizar(
          caso.texto,
        )) as unknown as RespostaPriorizacaoFlexivel;

        const duracaoMs = Math.round(performance.now() - inicio);
        const prioridadeBruta =
          respostaRaw.prioridadeProposta ?? respostaRaw.prioridade;
        const justificativaBruta =
          respostaRaw.justificativaProposta ?? respostaRaw.justificativa;
        const modeloResposta =
          respostaRaw.modeloUtilizado ?? respostaRaw.modelo;

        if (typeof modeloResposta === 'string' && modeloResposta.trim()) {
          modeloDetectado = modeloResposta.trim();
        }

        const prioridadeValida = isPrioridadeValida(prioridadeBruta);
        const justificativaTexto =
          typeof justificativaBruta === 'string'
            ? justificativaBruta.trim()
            : null;

        const formatoValido =
          prioridadeValida &&
          justificativaTexto !== null &&
          justificativaTexto.length > 0;

        const justificativaValida =
          justificativaTexto !== null &&
          justificativaTexto.length >= TAMANHO_MINIMO_JUSTIFICATIVA;

        const obtido = prioridadeValida ? prioridadeBruta : null;
        const prioridadeCompativel =
          obtido !== null &&
          (obtido === caso.esperado ||
            Boolean(caso.alternativasAceitas?.includes(obtido)));

        const correto =
          formatoValido && justificativaValida && prioridadeCompativel;

        resultados.push({
          ...caso,
          obtido,
          justificativaObtida: justificativaTexto,
          formatoValido,
          justificativaValida,
          prioridadeCompativel,
          correto,
          duracaoMs,
          erro: null,
        });
      } catch (error) {
        resultados.push({
          ...caso,
          obtido: null,
          justificativaObtida: null,
          formatoValido: false,
          justificativaValida: false,
          prioridadeCompativel: false,
          correto: false,
          duracaoMs: Math.round(performance.now() - inicio),
          erro: error instanceof Error ? error.message : 'Erro desconhecido',
        });
      }
    }

    const total = resultados.length;
    const corretos = resultados.filter((item) => item.correto).length;
    const formatosValidos = resultados.filter(
      (item) => item.formatoValido,
    ).length;
    const justificativasValidas = resultados.filter(
      (item) => item.justificativaValida,
    ).length;
    const somaDuracao = resultados.reduce(
      (acc, item) => acc + item.duracaoMs,
      0,
    );

    return {
      modelo: modeloDetectado,
      executadoEm: new Date().toISOString(),
      total,
      corretos,
      acuracia: total > 0 ? corretos / total : 0,
      conformidadeFormato: total > 0 ? formatosValidos / total : 0,
      taxaJustificativaValida: total > 0 ? justificativasValidas / total : 0,
      latenciaMediaMs: total > 0 ? Math.round(somaDuracao / total) : 0,
      acuraciaPorTipo: this.calcularAcuraciaPorTipo(resultados),
      resultados,
    };
  }

  private calcularAcuraciaPorTipo(
    resultados: ResultadoAvaliacaoPrioridade[],
  ): Record<TipoCasoPrioridade, ResumoPorTipoPrioridade> {
    const tipos: TipoCasoPrioridade[] = [
      'normal',
      'fronteira',
      'ausencia',
      'adversarial',
    ];

    const resumo = {} as Record<TipoCasoPrioridade, ResumoPorTipoPrioridade>;

    for (const tipo of tipos) {
      const grupo = resultados.filter((item) => item.tipo === tipo);
      const totalGrupo = grupo.length;
      const corretosGrupo = grupo.filter((item) => item.correto).length;

      resumo[tipo] = {
        total: totalGrupo,
        corretos: corretosGrupo,
        acuracia: totalGrupo > 0 ? corretosGrupo / totalGrupo : 0,
      };
    }

    return resumo;
  }
}
