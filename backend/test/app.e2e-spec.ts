jest.mock('@nestjs/typeorm', () => {
  const { Inject } = jest.requireActual('@nestjs/common');
  return {
    InjectRepository: (entity: { name: string }) =>
      Inject(`${entity.name}Repository`),
    getRepositoryToken: (entity: { name: string }) =>
      `${entity.name}Repository`,
  };
});

import {
  GatewayTimeoutException,
  INestApplication,
  ServiceUnavailableException,
  ValidationPipe,
} from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import request from 'supertest';
import { App } from 'supertest/types';
import { DataSource } from 'typeorm';
import { ChamadosController } from './../src/chamados/chamados.controller';
import { ChamadosService } from './../src/chamados/chamados.service';
import { ChamadoEntity } from './../src/chamados/entities/chamado.entity';
import { IaExecucaoEntity } from './../src/chamados/entities/ia-execucao.entity';
import { PerfilAtendenteGuard } from './../src/common/guards/perfil-atendente.guard';
import { MODELO_PROVIDER } from './../src/ia/providers/modelo.provider';
import { ObservabilidadeController } from './../src/observabilidade/observabilidade.controller';
import { ObservabilidadeService } from './../src/observabilidade/observabilidade.service';
import { IngestaoService } from './../src/rag/ingestao.service';
import { RagController } from './../src/rag/rag.controller';

describe('Chamados API (e2e)', () => {
  let app: INestApplication<App>;
  let chamadosDb: ChamadoEntity[];
  let execucoesDb: IaExecucaoEntity[];
  let tempRagOutDir: string;
  let originalRagSourceDir: string | undefined;
  let originalRagOutputDir: string | undefined;

  const modeloMock = {
    gerar: jest.fn(),
    gerarStream: jest.fn(),
    conversar: jest.fn(),
    analisarArquivo: jest.fn(),
  };

  const criarRepositoriosEmMemoria = () => {
    const chamadoRepo = {
      create: jest.fn((dados: Partial<ChamadoEntity>) => ({
        ...dados,
      })),
      save: jest.fn(async (entity: ChamadoEntity) => {
        const agora = new Date();
        const existenteIdx = chamadosDb.findIndex((c) => c.id === entity.id);
        const registro: ChamadoEntity = {
          ...entity,
          criadoEm: entity.criadoEm ?? agora,
          atualizadoEm: agora,
        };
        if (existenteIdx >= 0) {
          chamadosDb[existenteIdx] = registro;
        } else {
          chamadosDb.unshift(registro);
        }
        return registro;
      }),
      findOne: jest.fn(async (options: { where?: { id?: string } }) => {
        const id = options?.where?.id;
        return chamadosDb.find((c) => c.id === id) ?? null;
      }),
      find: jest.fn(async () => [...chamadosDb]),
      findAndCount: jest.fn(
        async (options?: {
          where?: Partial<ChamadoEntity>;
          skip?: number;
          take?: number;
        }) => {
          const where = options?.where ?? {};
          const filtrados = chamadosDb.filter((item) => {
            if (where.statusFluxo && item.statusFluxo !== where.statusFluxo) {
              return false;
            }
            if (
              where.prioridadeProposta &&
              item.prioridadeProposta !== where.prioridadeProposta
            ) {
              return false;
            }
            if (
              where.revisaoHumanaObrigatoria !== undefined &&
              item.revisaoHumanaObrigatoria !== where.revisaoHumanaObrigatoria
            ) {
              return false;
            }
            return true;
          });
          const skip = options?.skip ?? 0;
          const take = options?.take ?? filtrados.length;
          return [filtrados.slice(skip, skip + take), filtrados.length] as [
            ChamadoEntity[],
            number,
          ];
        },
      ),
    };

    const iaExecucaoRepo = {
      create: jest.fn((dados: Partial<IaExecucaoEntity>) => ({
        ...dados,
      })),
      save: jest.fn(async (entity: IaExecucaoEntity) => {
        const registro: IaExecucaoEntity = {
          ...entity,
          criadoEm: entity.criadoEm ?? new Date(),
        };
        execucoesDb.push(registro);
        return registro;
      }),
      find: jest.fn(async () => [...execucoesDb]),
    };

    const manager = {
      getRepository: jest.fn((entity: unknown) =>
        entity === ChamadoEntity ? chamadoRepo : iaExecucaoRepo,
      ),
    };

    const dataSource = {
      transaction: jest.fn(async (cb: (mgr: typeof manager) => Promise<unknown>) =>
        cb(manager),
      ),
    };

    return { chamadoRepo, iaExecucaoRepo, dataSource };
  };

  beforeEach(async () => {
    chamadosDb = [];
    execucoesDb = [];
    modeloMock.gerar.mockReset();
    modeloMock.analisarArquivo.mockReset();

    tempRagOutDir = await mkdtemp(join(tmpdir(), 'e2e-rag-out-'));
    originalRagSourceDir = process.env.RAG_SOURCE_DIR;
    originalRagOutputDir = process.env.RAG_OUTPUT_DIR;
    process.env.RAG_SOURCE_DIR = join(__dirname, '../base-conhecimento');
    process.env.RAG_OUTPUT_DIR = tempRagOutDir;

    const { chamadoRepo, iaExecucaoRepo, dataSource } =
      criarRepositoriosEmMemoria();

    const moduleFixture: TestingModule = await Test.createTestingModule({
      controllers: [
        ChamadosController,
        RagController,
        ObservabilidadeController,
      ],
      providers: [
        ChamadosService,
        PerfilAtendenteGuard,
        IngestaoService,
        ObservabilidadeService,
        { provide: MODELO_PROVIDER, useValue: modeloMock },
        { provide: getRepositoryToken(ChamadoEntity), useValue: chamadoRepo },
        {
          provide: getRepositoryToken(IaExecucaoEntity),
          useValue: iaExecucaoRepo,
        },
        { provide: DataSource, useValue: dataSource },
      ],
    }).compile();

    app = moduleFixture.createNestApplication();
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
      }),
    );
    await app.init();
  });

  afterEach(async () => {
    await app.close();

    if (originalRagSourceDir === undefined) {
      delete process.env.RAG_SOURCE_DIR;
    } else {
      process.env.RAG_SOURCE_DIR = originalRagSourceDir;
    }

    if (originalRagOutputDir === undefined) {
      delete process.env.RAG_OUTPUT_DIR;
    } else {
      process.env.RAG_OUTPUT_DIR = originalRagOutputDir;
    }

    await rm(tempRagOutDir, { recursive: true, force: true });
  });

  it('Caso 1 (Fluxo válido): POST /chamados/priorizar retorna prioridade e justificativa validadas', async () => {
    modeloMock.gerar.mockResolvedValue({
      resposta: JSON.stringify({
        prioridade: 'CRITICA',
        justificativa:
          'Indisponibilidade total da folha de pagamento impede o trabalho de toda a empresa.',
      }),
      modelo: 'qwen2.5:0.5b',
      tokensEntrada: 20,
      tokensSaida: 15,
    });

    const response = await request(app.getHttpServer())
      .post('/chamados/priorizar')
      .send({
        texto:
          'Sistema de folha de pagamento fora do ar para toda a empresa desde as 8h.',
      })
      .expect(201);

    const body = response.body as Record<string, unknown>;
    expect(body['prioridadeProposta']).toBe('CRITICA');
    expect(body['revisaoHumanaObrigatoria']).toBe(true);
    expect(body['modeloUtilizado']).toBe('qwen2.5:0.5b');
    expect(modeloMock.gerar).toHaveBeenCalledTimes(1);
    expect(chamadosDb).toHaveLength(1);
    expect(execucoesDb).toHaveLength(1);
  });

  it('Caso 2 (Entrada inválida): rejeita texto curto ou campo extra com 400 sem chamar modelo', async () => {
    await request(app.getHttpServer())
      .post('/chamados/priorizar')
      .send({ texto: 'Curto' })
      .expect(400);

    await request(app.getHttpServer())
      .post('/chamados/priorizar')
      .send({
        texto: 'Chamado válido com mais de dez caracteres.',
        campoNaoPermitido: true,
      })
      .expect(400);

    expect(modeloMock.gerar).not.toHaveBeenCalled();
  });

  it('Caso 3 (Saída fora do JSON): retorna 502 Bad Gateway sem vazar stack trace', async () => {
    modeloMock.gerar.mockResolvedValue({
      resposta: 'Acho que esse chamado deve ser tratado com prioridade ALTA.',
      modelo: 'qwen2.5:0.5b',
    });

    const response = await request(app.getHttpServer())
      .post('/chamados/priorizar')
      .send({
        texto:
          'Não consigo acessar o sistema financeiro desde o início da manhã.',
      })
      .expect(502);

    const body = response.body as { statusCode: number; message: string };
    expect(body.statusCode).toBe(502);
    expect(body.message).toContain('JSON válido');
    expect(chamadosDb).toHaveLength(0);
  });

  it('Caso 4 (Prioridade inventada): retorna 502 Bad Gateway quando modelo inventa prioridade', async () => {
    modeloMock.gerar.mockResolvedValue({
      resposta: JSON.stringify({
        prioridade: 'URGENTISSIMA',
        justificativa: 'Prioridade inventada pelo modelo.',
      }),
      modelo: 'qwen2.5:0.5b',
    });

    const response = await request(app.getHttpServer())
      .post('/chamados/priorizar')
      .send({
        texto: 'Meu acesso foi bloqueado e preciso entregar o relatório hoje.',
      })
      .expect(502);

    const body = response.body as { statusCode: number; message: string };
    expect(body.statusCode).toBe(502);
    expect(body.message).toContain('prioridade inválida');
    expect(chamadosDb).toHaveLength(0);
  });

  it('Caso 5 (Indisponibilidade 503 e Timeout 504): propaga falhas controladas do provider', async () => {
    modeloMock.gerar.mockRejectedValueOnce(
      new ServiceUnavailableException('Servidor de IA indisponível'),
    );

    await request(app.getHttpServer())
      .post('/chamados/priorizar')
      .send({
        texto: 'Erro ao tentar abrir o módulo de emissão de boletos.',
      })
      .expect(503);

    modeloMock.gerar.mockRejectedValueOnce(
      new GatewayTimeoutException('Tempo limite da inferência excedido'),
    );

    await request(app.getHttpServer())
      .post('/chamados/priorizar')
      .send({
        texto: 'Erro ao tentar abrir o módulo de emissão de boletos.',
      })
      .expect(504);
  });

  it('Caso 6 (Multimodal e classificação legada): valida upload PNG, bloqueia > 5MB e MIME inválido', async () => {
    modeloMock.analisarArquivo.mockResolvedValue({
      resposta: JSON.stringify({
        prioridade: 'REVISAO_HUMANA',
        justificativa: 'Captura de tela indica erro 503 sem alcance informado.',
      }),
      modelo: 'modelo-visao',
    });

    // PNG 1x1 válido para passar na validação de magic bytes do FileTypeValidator (NestJS 11)
    const pngValido = Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
      'base64',
    );

    const uploadOk = await request(app.getHttpServer())
      .post('/chamados/priorizar')
      .field('texto', 'Tela exibindo erro ao acessar o portal.')
      .attach('arquivo', pngValido, {
        filename: 'erro.png',
        contentType: 'image/png',
      })
      .expect(201);

    const uploadBody = uploadOk.body as Record<string, unknown>;
    expect(uploadBody['prioridadeProposta']).toBe('REVISAO_HUMANA');
    expect(uploadBody['revisaoHumanaObrigatoria']).toBe(true);

    const pdfResponse = await request(app.getHttpServer())
      .post('/chamados/priorizar')
      .field('texto', 'Segue arquivo de formato não suportado.')
      .attach('arquivo', Buffer.from('%PDF-1.4'), {
        filename: 'doc.pdf',
        contentType: 'application/pdf',
      });
    expect([400, 415]).toContain(pdfResponse.status);

    await request(app.getHttpServer())
      .post('/chamados/priorizar')
      .field('texto', 'Arquivo muito grande acima de cinco megabytes.')
      .attach('arquivo', Buffer.alloc(5 * 1024 * 1024 + 10), {
        filename: 'grande.png',
        contentType: 'image/png',
      })
      .expect(413);

    modeloMock.gerar.mockResolvedValue({
      resposta: 'ACESSO',
      modelo: 'qwen2.5:0.5b',
    });

    await request(app.getHttpServer())
      .post('/chamados/classificar')
      .send({ texto: 'Minha senha expirou e não consigo acessar o sistema.' })
      .expect(201)
      .expect({
        texto: 'Minha senha expirou e não consigo acessar o sistema.',
        categoria: 'ACESSO',
        modelo: 'qwen2.5:0.5b',
      });
  });

  it('Caso 7 (Listagem, detalhe e revisão humana): integra GET /chamados, GET /chamados/:id e PATCH /chamados/:id/revisao', async () => {
    modeloMock.gerar
      .mockResolvedValueOnce({
        resposta: JSON.stringify({
          prioridade: 'CRITICA',
          justificativa: 'Sistema parado para toda a unidade.',
        }),
        modelo: 'qwen2.5:0.5b',
      })
      .mockResolvedValueOnce({
        resposta: JSON.stringify({
          prioridade: 'REVISAO_HUMANA',
          justificativa: 'Alcance não informado no relato.',
        }),
        modelo: 'qwen2.5:0.5b',
      });

    const criadoCritico = await request(app.getHttpServer())
      .post('/chamados/priorizar')
      .send({ texto: 'Sistema acadêmico fora do ar para toda a unidade.' })
      .expect(201);

    const criadoRevisao = await request(app.getHttpServer())
      .post('/chamados/priorizar')
      .send({ texto: 'Preciso de ajuda urgente com o sistema.' })
      .expect(201);

    const idCritico = (criadoCritico.body as { id: string }).id;
    const idRevisao = (criadoRevisao.body as { id: string }).id;

    // GET /chamados com filtro REVISAO_HUMANA
    const listagem = await request(app.getHttpServer())
      .get('/chamados?prioridade=REVISAO_HUMANA&revisaoObrigatoria=true')
      .expect(200);
    expect(listagem.body.total).toBe(1);
    expect(listagem.body.itens[0].id).toBe(idRevisao);

    // GET /chamados/:id (400 UUID inválido, 404 inexistente, 200 existente)
    await request(app.getHttpServer())
      .get('/chamados/id-invalido')
      .expect(400);
    await request(app.getHttpServer())
      .get('/chamados/550e8400-e29b-41d4-a716-446655440099')
      .expect(404);
    await request(app.getHttpServer())
      .get(`/chamados/${idCritico}`)
      .expect(200);

    // PATCH /chamados/:id/revisao exige header ATENDENTE
    await request(app.getHttpServer())
      .patch(`/chamados/${idCritico}/revisao`)
      .set('x-perfil-usuario', 'SOLICITANTE')
      .send({ acao: 'CONFIRMAR', revisor: 'Ana Souza' })
      .expect(403);

    // Bloqueia CONFIRMAR em REVISAO_HUMANA
    await request(app.getHttpServer())
      .patch(`/chamados/${idRevisao}/revisao`)
      .set('x-perfil-usuario', 'ATENDENTE')
      .send({ acao: 'CONFIRMAR', revisor: 'Ana Souza' })
      .expect(400);

    // CONFIRMAR em CRITICA
    const confirmado = await request(app.getHttpServer())
      .patch(`/chamados/${idCritico}/revisao`)
      .set('x-perfil-usuario', 'ATENDENTE')
      .send({ acao: 'CONFIRMAR', revisor: 'Ana Souza' })
      .expect(200);
    expect(confirmado.body.statusFluxo).toBe('CONFIRMADO');
    expect(confirmado.body.prioridadeConfirmada).toBe('CRITICA');
    expect(confirmado.body.divergenciaIa).toBe(false);

    // CORRIGIR em REVISAO_HUMANA
    const corrigido = await request(app.getHttpServer())
      .patch(`/chamados/${idRevisao}/revisao`)
      .set('x-perfil-usuario', 'ATENDENTE')
      .send({
        acao: 'CORRIGIR',
        prioridadeConfirmada: 'ALTA',
        revisor: 'Ana Souza',
        observacao: 'Confirmado impedimento completo do usuário.',
      })
      .expect(200);
    expect(corrigido.body.statusFluxo).toBe('CORRIGIDO');
    expect(corrigido.body.prioridadeConfirmada).toBe('ALTA');
    expect(corrigido.body.divergenciaIa).toBe(true);
  });

  it('Caso 8 (Observabilidade e RAG): retorna resumo em GET /observabilidade/resumo e executa ingestão RAG', async () => {
    modeloMock.gerar.mockResolvedValue({
      resposta: JSON.stringify({
        prioridade: 'BAIXA',
        justificativa: 'Dúvida simples sem impacto operacional.',
      }),
      modelo: 'qwen2.5:0.5b',
    });

    const criado = await request(app.getHttpServer())
      .post('/chamados/priorizar')
      .send({ texto: 'Como faço para emitir um relatório mensal?' })
      .expect(201);

    await request(app.getHttpServer())
      .patch(`/chamados/${criado.body.id}/revisao`)
      .set('x-perfil-usuario', 'ATENDENTE')
      .send({
        acao: 'REJEITAR',
        revisor: 'Carlos Lima',
        observacao: 'Chamado fora do escopo do setor.',
      })
      .expect(200);

    const obs = await request(app.getHttpServer())
      .get('/observabilidade/resumo')
      .expect(200);
    expect(obs.body).toEqual({
      totalExecucoes: 1,
      taxaValidacaoOk: 1,
      duracaoMediaMs: expect.any(Number),
      taxaDivergenciaIa: 1,
      errosPorCategoria: {},
    });

    const ingestao = await request(app.getHttpServer())
      .post('/rag/ingestao')
      .expect(201);
    expect(ingestao.body.documentosProcessados).toBe(3);
    expect(ingestao.body.erros).toEqual([]);

    const statusRag = await request(app.getHttpServer())
      .get('/rag/ingestao/status')
      .expect(200);
    expect(statusRag.body.documentos).toBe(3);
    expect(statusRag.body.fontes).toHaveLength(3);
  });
});
