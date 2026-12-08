import {
  BadGatewayException,
  BadRequestException,
  HttpException,
  Inject,
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import {
  MODELO_PROVIDER,
  type GerarRespostaOutput,
  type ModeloProvider,
} from '../ia/providers/modelo.provider';
import {
  isChamadoCategoria,
  type ChamadoCategoria,
} from './domain/chamado-categoria';
import {
  ChamadoPrioridade,
  isChamadoPrioridade,
} from './domain/chamado-prioridade';
import { buildClassificacaoPrompt } from './prompts/classificacao.prompt';
import { buildPriorizacaoPrompt } from './prompts/priorizacao.prompt';
import { DataSource, Repository, type FindOptionsWhere } from 'typeorm';
import { InjectRepository } from '@nestjs/typeorm';
import { ChamadoEntity } from './entities/chamado.entity';
import { ChamadoStatusFluxo, OrigemAlteracao, PrioridadeProposta } from '../types/types';
import { ChamadoResponseDto } from './dto/chamado-response.dto';
import { randomUUID } from 'crypto';
import { ListarChamadosDto } from './dto/listar-chamados.dto';
import { RevisarChamadoDto } from './dto/revisar-chamado.dto';
import { IaExecucaoEntity } from './entities/ia-execucao.entity';


export interface ClassificacaoResultado {
  texto: string;
  categoria: ChamadoCategoria;
  modelo: string;
}

const TIPOS_IMAGEM = new Set([
  'image/png',
  'image/jpeg',
  'image/webp',
  'text/plain',
]);

type UploadedFile = {
  buffer: Buffer;
  mimetype: string;
  originalname: string;
};

export interface PriorizacaoResultado {
  texto: string;
  prioridade: ChamadoPrioridade | 'REVISAO_HUMANA';
  justificativa: string;
  modelo: string;
  revisaoHumanaObrigatoria: boolean;
}

interface PriorizacaoModeloOutput {
  prioridade: string;
  justificativa: string;
}

@Injectable()
export class ChamadosService {
  constructor(
    @Inject(MODELO_PROVIDER)
    private readonly modelo: ModeloProvider,

    @InjectRepository(ChamadoEntity)
    private readonly chamadoRepository: Repository<ChamadoEntity>,

    private readonly dataSource: DataSource,
  ) { }

  async classificar(textoOriginal: string): Promise<ClassificacaoResultado> {
    const texto = textoOriginal.trim();
    const prompt = buildClassificacaoPrompt(texto);
    const resultado = await this.modelo.gerar({ mensagem: prompt });
    const categoria = resultado.resposta.trim().toUpperCase();

    if (!isChamadoCategoria(categoria)) {
      throw new BadGatewayException('O modelo retornou uma categoria inválida');
    }

    return {
      texto,
      categoria,
      modelo: resultado.modelo,
    };
  }

  async priorizar(
    textoOriginal: string,
    arquivo?: UploadedFile,
    signal?: AbortSignal,
  ): Promise<ChamadoResponseDto> {
    if (signal?.aborted) {
      throw new HttpException('Requisição cancelada pelo cliente', 499);
    }

    const texto = textoOriginal.trim();
    if (texto.length < 10 || texto.length > 2000) {
      throw new BadRequestException(
        'O texto deve conter entre 10 e 2000 caracteres após remover espaços externos',
      );
    }

    const prompt = buildPriorizacaoPrompt(texto);

    let resultado: GerarRespostaOutput;
    let inicioExecucao: number;

    if (arquivo) {
      if (!TIPOS_IMAGEM.has(arquivo.mimetype)) {
        throw new BadRequestException('O tipo de arquivo não é suportado');
      }

      if (arquivo.mimetype === 'text/plain') {
        const decodedText = arquivo.buffer.toString('utf-8');
        const quantidadeCaracteres = Array.from(decodedText).length;

        if (decodedText.trim().length === 0) {
          throw new BadRequestException('O arquivo de texto não pode estar vazio');
        }

        if (quantidadeCaracteres > 20000) {
          throw new BadRequestException('O arquivo de texto é muito grande');
        }

        const mensagem = `${prompt}\n\nConteúdo do arquivo:\n${decodedText}`;
        inicioExecucao = performance.now();
        resultado = await this.modelo.gerar({
          mensagem,
          signal,
          format: 'json',
        });
      } else {
        const imagemBase64 = arquivo.buffer.toString('base64');
        inicioExecucao = performance.now();
        resultado = await this.modelo.analisarArquivo({
          prompt,
          imagemBase64,
          signal,
          format: 'json',
        });
      }
    } else {
      inicioExecucao = performance.now();
      resultado = await this.modelo.gerar({
        mensagem: prompt,
        signal,
        format: 'json',
      });
    }

    const duracaoMs = Math.round(performance.now() - inicioExecucao);

    if (signal?.aborted) {
      throw new HttpException('Requisição cancelada pelo cliente', 499);
    }

    const parsed = this.parseAndValidatePriorizacao(resultado.resposta.trim());

    const prioridade = parsed.prioridade.trim().toUpperCase();

    if (
      !isChamadoPrioridade(prioridade) &&
      prioridade !== 'REVISAO_HUMANA'
    ) {
      throw new BadGatewayException(
        'O modelo retornou uma prioridade inválida',
      );
    }

    const justificativa = parsed.justificativa.trim();

    if (!parsed.justificativa || parsed.justificativa.trim().length === 0) {
      throw new BadGatewayException(
        'O modelo não retornou uma justificativa válida',
      );
    }

    const revisaoHumanaObrigatoria =
    prioridade === 'REVISAO_HUMANA' ||
    prioridade === 'CRITICA';

    if (signal?.aborted) {
      throw new HttpException('Requisição cancelada pelo cliente', 499);
    }

    const chamado = this.chamadoRepository.create({
    id: randomUUID(),

    textoOriginal: texto,

    anexoNome: arquivo?.originalname ?? null,
    anexoTipo: arquivo?.mimetype ?? null,

    prioridadeProposta: prioridade as PrioridadeProposta,
    justificativaProposta: justificativa,

    revisaoHumanaObrigatoria,

    statusFluxo: 'AGUARDANDO_REVISAO',
    origemUltimaAlteracao: 'IA',

    divergenciaIa: false,
    fontesRag: [],

    modeloUtilizado: resultado.modelo,
    versaoPrompt: 'priorizacao-v1',
  });

  try{
    const savedChamado = await this.dataSource.transaction(async (manager) => {
      const chamadoRepository = manager.getRepository(ChamadoEntity);
      const iaExecucaoRepository = manager.getRepository(IaExecucaoEntity);
      const chamadoSalvo = await chamadoRepository.save(chamado);

      const iaExecucao = iaExecucaoRepository.create({
          id: randomUUID(),
          chamadoId: chamadoSalvo.id,
          operacao: 'PRIORIZAR',
          modelo: resultado.modelo,
          versaoPrompt: 'priorizacao-v1',
          duracaoMs,
          tokensEntrada: resultado.tokensEntrada ?? null,
          tokensSaida: resultado.tokensSaida ?? null,
          validacaoOk: true,
          categoriaErro: null,
          etapaFalha: null,
        });

        await iaExecucaoRepository.save(iaExecucao);

        return chamadoSalvo;
    })
    return this.toResponseDto(savedChamado);
  }catch (error) {
    throw new ServiceUnavailableException('Erro ao salvar o chamado e a execução da IA', { cause: error });
  }
}

async revisarChamado(
  id: string,
  dto: RevisarChamadoDto,
): Promise<ChamadoResponseDto> {
  const chamado = await this.chamadoRepository.findOne({
    where: { id },
  });

  if (!chamado) {
    throw new NotFoundException('Chamado não encontrado');
  }

  const revisor = dto.revisor.trim();

  if (revisor.length < 2 || revisor.length > 120) {
    throw new BadRequestException(
      'O nome do revisor deve conter entre 2 e 120 caracteres',
    );
  }

  if (dto.acao === 'CONFIRMAR') {
    if (chamado.prioridadeProposta === 'REVISAO_HUMANA') {
      throw new BadRequestException(
        'Não é permitido confirmar uma proposta REVISAO_HUMANA. Utilize CORRIGIR.',
      );
    }

    chamado.statusFluxo = 'CONFIRMADO';
    chamado.prioridadeConfirmada = chamado.prioridadeProposta;
    chamado.justificativaConfirmada =
      dto.justificativaConfirmada?.trim() || chamado.justificativaProposta;
    chamado.divergenciaIa = false;
  }

  if (dto.acao === 'CORRIGIR') {
    if (
      !dto.prioridadeConfirmada ||
      !isChamadoPrioridade(dto.prioridadeConfirmada)
    ) {
      throw new BadRequestException(
        'Informe uma prioridade válida: BAIXA, MEDIA, ALTA ou CRITICA',
      );
    }

    chamado.statusFluxo = 'CORRIGIDO';
    chamado.prioridadeConfirmada = dto.prioridadeConfirmada;
    chamado.justificativaConfirmada =
      dto.justificativaConfirmada?.trim() || chamado.justificativaProposta;

    chamado.divergenciaIa =
      dto.prioridadeConfirmada !== chamado.prioridadeProposta;
  }

  if (dto.acao === 'REJEITAR') {
    const observacao = dto.observacao?.trim();

    if (!observacao) {
      throw new BadRequestException(
        'A observação é obrigatória para rejeitar um chamado',
      );
    }

    chamado.statusFluxo = 'REJEITADO';
    chamado.divergenciaIa = true;
    chamado.observacaoRevisao = observacao;
  }

  chamado.origemUltimaAlteracao = 'REVISAO_HUMANA';
  chamado.revisadoPor = revisor;
  chamado.revisadoEm = new Date();

  if (dto.acao !== 'REJEITAR') {
    chamado.observacaoRevisao = dto.observacao?.trim() || null;
  }

  const chamadoAtualizado = await this.chamadoRepository.save(chamado);

  return this.toResponseDto(chamadoAtualizado);
}

async getChamados(
  filtros: ListarChamadosDto,
): Promise<{
  itens: ChamadoResponseDto[];
  total: number;
}> {
  const {
    status,
    prioridade,
    revisaoObrigatoria,
    pagina = 1,
    limite = 10,
  } = filtros

  const where: FindOptionsWhere<ChamadoEntity> = {};

  if (status) {
    where.statusFluxo = status;
  }
  if (prioridade) {
    where.prioridadeProposta = prioridade;
  }
  if (revisaoObrigatoria !== undefined) {
    where.revisaoHumanaObrigatoria = revisaoObrigatoria;
  }

  const [chamados, total] = await this.chamadoRepository.findAndCount({
    where,  
    order: {
      criadoEm: 'DESC',
    },
    skip: (pagina - 1) * limite,
    take: limite,
  });

  return {
    itens: chamados.map((chamado) => this.toResponseDto(chamado)),
    total,
  };
}

async getChamadosId(id: string): Promise<ChamadoResponseDto> {
  const chamado = await this.chamadoRepository.findOne({
    where: { id },
  });

  if (!chamado) {
    throw new NotFoundException('Chamado não encontrado');
  }
  return this.toResponseDto(chamado);
}

private toResponseDto(
  chamado: ChamadoEntity,
): ChamadoResponseDto {
  return {
    id: chamado.id,
    textoOriginal: chamado.textoOriginal,

    anexo:
      chamado.anexoNome && chamado.anexoTipo
        ? {
            nome: chamado.anexoNome,
            mimeType: chamado.anexoTipo,
          }
        : null,

    prioridadeProposta: chamado.prioridadeProposta,
    justificativaProposta: chamado.justificativaProposta,
    revisaoHumanaObrigatoria: chamado.revisaoHumanaObrigatoria,

    prioridadeConfirmada: chamado.prioridadeConfirmada ?? null,
    justificativaConfirmada: chamado.justificativaConfirmada ?? null,

    statusFluxo: chamado.statusFluxo,
    origemUltimaAlteracao: chamado.origemUltimaAlteracao,

    revisadoPor: chamado.revisadoPor ?? null,
    observacaoRevisao: chamado.observacaoRevisao ?? null,

    divergenciaIa: chamado.divergenciaIa,
    fontesRag: chamado.fontesRag ?? [],

    modeloUtilizado: chamado.modeloUtilizado,
    versaoPrompt: chamado.versaoPrompt,

    criadoEm: chamado.criadoEm,
    atualizadoEm: chamado.atualizadoEm,
    revisadoEm: chamado.revisadoEm ?? null,
  };
}

  private parseAndValidatePriorizacao(
      resposta: string,
    ): PriorizacaoModeloOutput {
    let parsed: unknown;
    try {
      parsed = JSON.parse(resposta.trim());
    } catch {
      throw new BadGatewayException('Resposta do modelo não é um JSON válido');
    }

    if (typeof parsed !== 'object' || parsed === null) {
      throw new BadGatewayException('Resposta do modelo não é um objeto JSON');
    }

    const { prioridade, justificativa } = parsed as Record<string, unknown>;

    if (typeof prioridade !== 'string') {
      throw new BadGatewayException('Campo "prioridade" ausente ou inválido');
    }

    if (typeof justificativa !== 'string') {
      throw new BadGatewayException(
        'Campo "justificativa" ausente ou inválido',
      );
    }

    return { prioridade, justificativa };
  }
}
