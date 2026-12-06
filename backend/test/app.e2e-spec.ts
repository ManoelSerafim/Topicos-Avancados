import {
  GatewayTimeoutException,
  INestApplication,
  ServiceUnavailableException,
  ValidationPipe,
} from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types';
import { AppModule } from './../src/app.module';
import { MODELO_PROVIDER } from './../src/ia/providers/modelo.provider';

describe('Chamados API (e2e)', () => {
  let app: INestApplication<App>;
  const modeloMock = {
    gerar: jest.fn(),
    gerarStream: jest.fn(),
    conversar: jest.fn(),
    analisarArquivo: jest.fn(),
  };

  beforeEach(async () => {
    modeloMock.gerar.mockReset();
    modeloMock.analisarArquivo.mockReset();

    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(MODELO_PROVIDER)
      .useValue(modeloMock)
      .compile();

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
  });

  it('Caso 1 (Fluxo válido): POST /chamados/priorizar retorna prioridade e justificativa validadas', async () => {
    modeloMock.gerar.mockResolvedValue({
      resposta: JSON.stringify({
        prioridade: 'CRITICA',
        justificativa:
          'Indisponibilidade total da folha de pagamento impede o trabalho de toda a empresa.',
      }),
      modelo: 'qwen2.5:0.5b',
    });

    const response = await request(app.getHttpServer())
      .post('/chamados/priorizar')
      .send({
        texto:
          'Sistema de folha de pagamento fora do ar para toda a empresa desde as 8h.',
      })
      .expect(201);

    const body = response.body as Record<string, unknown>;
    const prioridade = body['prioridadeProposta'] ?? body['prioridade'];
    const modelo = body['modeloUtilizado'] ?? body['modelo'];
    expect(prioridade).toBe('CRITICA');
    expect(modelo).toBe('qwen2.5:0.5b');
    expect(modeloMock.gerar).toHaveBeenCalledTimes(1);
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

    const uploadOk = await request(app.getHttpServer())
      .post('/chamados/priorizar')
      .field('texto', 'Tela exibindo erro ao acessar o portal.')
      .attach('arquivo', Buffer.from('png-simulado'), {
        filename: 'erro.png',
        contentType: 'image/png',
      })
      .expect(201);

    const uploadBody = uploadOk.body as Record<string, unknown>;
    expect(uploadBody['prioridadeProposta'] ?? uploadBody['prioridade']).toBe(
      'REVISAO_HUMANA',
    );
    expect(
      uploadBody['revisaoHumanaObrigatoria'] ?? uploadBody['revisaoHumana'],
    ).toBe(true);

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
});
