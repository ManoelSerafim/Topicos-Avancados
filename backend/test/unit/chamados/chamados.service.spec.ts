jest.mock('@nestjs/typeorm', () => {
  const { Inject } = jest.requireActual('@nestjs/common');
  return {
    InjectRepository: () => Inject('ChamadoEntityRepository'),
  };
});

import { Test } from '@nestjs/testing';
import {
  BadRequestException,
  GatewayTimeoutException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { DataSource } from 'typeorm';
import { MODELO_PROVIDER } from '../../../src/ia/providers/modelo.provider';
import { ChamadosService } from '../../../src/chamados/chamados.service';
import { ChamadoEntity } from '../../../src/chamados/entities/chamado.entity';
import { IaExecucaoEntity } from '../../../src/chamados/entities/ia-execucao.entity';

describe('ChamadosService', () => {
  const gerar = jest.fn();
  const analisarArquivo = jest.fn();
  const create = jest.fn();
  const chamadoSave = jest.fn();
  const iaExecucaoCreate = jest.fn();
  const iaExecucaoSave = jest.fn();
  const chamadoRepository = { create, save: chamadoSave };
  const iaExecucaoRepository = {
    create: iaExecucaoCreate,
    save: iaExecucaoSave,
  };
  const manager = {
    getRepository: jest.fn((entity) =>
      entity === ChamadoEntity ? chamadoRepository : iaExecucaoRepository,
    ),
  };
  const dataSource = {
    transaction: jest.fn(async (callback) => callback(manager)),
  };
  let service: ChamadosService;

  const respostaValida = {
    resposta: JSON.stringify({
      prioridade: 'ALTA',
      justificativa: 'O acesso ao sistema essencial está indisponível.',
    }),
    modelo: 'modelo-controlado',
    tokensEntrada: 42,
    tokensSaida: 17,
  };

  beforeEach(async () => {
    gerar.mockReset();
    analisarArquivo.mockReset();
    create.mockReset().mockImplementation((chamado) => chamado);
    chamadoSave.mockReset().mockImplementation(async (chamado) => ({
      ...chamado,
      criadoEm: new Date(),
      atualizadoEm: new Date(),
    }));
    iaExecucaoCreate.mockReset().mockImplementation((execucao) => execucao);
    iaExecucaoSave.mockReset().mockImplementation(async (execucao) => execucao);
    manager.getRepository.mockClear();
    dataSource.transaction.mockClear();

    const moduleRef = await Test.createTestingModule({
      providers: [
        ChamadosService,
        {
          provide: MODELO_PROVIDER,
          useValue: { gerar, analisarArquivo },
        },
        {
          provide: 'ChamadoEntityRepository',
          useValue: chamadoRepository,
        },
        {
          provide: DataSource,
          useValue: dataSource,
        },
      ],
    }).compile();

    service = moduleRef.get(ChamadosService);
  });

  describe('priorizar', () => {
    const texto = 'Não consigo acessar o sistema de folha de pagamento.';

    it('persiste e retorna o chamado depois de validar a resposta', async () => {
      gerar.mockResolvedValue(respostaValida);

      const resultado = await service.priorizar(texto);

      expect(resultado.prioridadeProposta).toBe('ALTA');
      expect(resultado.revisaoHumanaObrigatoria).toBe(false);
      expect(gerar).toHaveBeenCalledWith(
        expect.objectContaining({ format: 'json' }),
      );
      expect(chamadoSave).toHaveBeenCalledTimes(1);
      expect(iaExecucaoSave).toHaveBeenCalledTimes(1);

      expect(iaExecucaoCreate).toHaveBeenCalledWith(
        expect.objectContaining({
          chamadoId: create.mock.results[0].value.id,
          operacao: 'PRIORIZAR',
          modelo: 'modelo-controlado',
          versaoPrompt: 'priorizacao-v1',
          tokensEntrada: 42,
          tokensSaida: 17,
          validacaoOk: true,
          categoriaErro: null,
          etapaFalha: null,
        }),
      );

      expect(
        iaExecucaoCreate.mock.calls[0][0].duracaoMs,
      ).toEqual(expect.any(Number));
    });

    it('marca revisão humana para prioridade CRITICA', async () => {
      gerar.mockResolvedValue({
        resposta: JSON.stringify({
          prioridade: 'CRITICA',
          justificativa: 'O sistema está indisponível para todos.',
        }),
        modelo: 'modelo-controlado',
      });

      const resultado = await service.priorizar(texto);

      expect(resultado.revisaoHumanaObrigatoria).toBe(true);
    });

    it('rejeita texto que fica curto depois do trim sem chamar o modelo', async () => {
      await expect(service.priorizar('          ')).rejects.toBeInstanceOf(
        BadRequestException,
      );

      expect(gerar).not.toHaveBeenCalled();
      expect(chamadoSave).not.toHaveBeenCalled();
      expect(iaExecucaoSave).not.toHaveBeenCalled();
    });

    it('rejeita arquivo TXT vazio sem chamar o modelo', async () => {
      await expect(
        service.priorizar(texto, {
          buffer: Buffer.alloc(0),
          mimetype: 'text/plain',
          originalname: 'vazio.txt',
        }),
      ).rejects.toBeInstanceOf(BadRequestException);

      expect(gerar).not.toHaveBeenCalled();
      expect(chamadoSave).not.toHaveBeenCalled();
      expect(iaExecucaoSave).not.toHaveBeenCalled();
    });

    it('rejeita arquivo TXT composto apenas por espaços', async () => {
      await expect(
        service.priorizar(texto, {
          buffer: Buffer.from('   \n\t  '),
          mimetype: 'text/plain',
          originalname: 'vazio.txt',
        }),
      ).rejects.toBeInstanceOf(BadRequestException);

      expect(gerar).not.toHaveBeenCalled();
      expect(chamadoSave).not.toHaveBeenCalled();
      expect(iaExecucaoSave).not.toHaveBeenCalled();
    });

    it('limita TXT por caracteres Unicode, não por unidades UTF-16', async () => {
      gerar.mockResolvedValue(respostaValida);
      const conteudo = '\u{1f600}'.repeat(10001);

      await service.priorizar(texto, {
        buffer: Buffer.from(conteudo),
        mimetype: 'text/plain',
        originalname: 'conteudo.txt',
      });

      expect(gerar).toHaveBeenCalledTimes(1);
      expect(chamadoSave).toHaveBeenCalledTimes(1);
      expect(iaExecucaoSave).toHaveBeenCalledTimes(1);
    });

    it('rejeita TXT com mais de 20.000 caracteres', async () => {
      await expect(
        service.priorizar(texto, {
          buffer: Buffer.from('\u{1f600}'.repeat(20001)),
          mimetype: 'text/plain',
          originalname: 'grande.txt',
        }),
      ).rejects.toBeInstanceOf(BadRequestException);

      expect(gerar).not.toHaveBeenCalled();
      expect(chamadoSave).not.toHaveBeenCalled();
      expect(iaExecucaoSave).not.toHaveBeenCalled();
    });

    it('não persiste quando a resposta do modelo não é JSON válido', async () => {
      gerar.mockResolvedValue({
        resposta: 'ALTA - sistema indisponível',
        modelo: 'modelo-controlado',
      });

      await expect(service.priorizar(texto)).rejects.toThrow(
        'JSON válido',
      );

      expect(chamadoSave).not.toHaveBeenCalled();
      expect(iaExecucaoSave).not.toHaveBeenCalled();
    });

    it('não persiste uma prioridade fora do domínio', async () => {
      gerar.mockResolvedValue({
        resposta: JSON.stringify({
          prioridade: 'URGENTE',
          justificativa: 'O sistema está indisponível.',
        }),
        modelo: 'modelo-controlado',
      });

      await expect(service.priorizar(texto)).rejects.toThrow(
        'prioridade inválida',
      );

      expect(chamadoSave).not.toHaveBeenCalled();
      expect(iaExecucaoSave).not.toHaveBeenCalled();
    });

    it('valida a resposta do modelo também para imagens', async () => {
      analisarArquivo.mockResolvedValue({
        resposta: 'resposta sem JSON',
        modelo: 'modelo-controlado',
      });

      await expect(
        service.priorizar(texto, {
          buffer: Buffer.from('imagem'),
          mimetype: 'image/png',
          originalname: 'anexo.png',
        }),
      ).rejects.toThrow('JSON válido');

      expect(analisarArquivo).toHaveBeenCalledWith(
        expect.objectContaining({ format: 'json' }),
      );
      expect(chamadoSave).not.toHaveBeenCalled();
      expect(iaExecucaoSave).not.toHaveBeenCalled();
    });

    it.each([
      ['timeout', new GatewayTimeoutException()],
      ['Ollama indisponível', new ServiceUnavailableException()],
    ])('não persiste quando ocorre %s', async (_cenario, erro) => {
      gerar.mockRejectedValue(erro);

      await expect(service.priorizar(texto)).rejects.toBe(erro);

      expect(chamadoSave).not.toHaveBeenCalled();
      expect(iaExecucaoSave).not.toHaveBeenCalled();
    });

    it('não persiste se o cliente cancelar antes da validação final', async () => {
      const abortController = new AbortController();
      gerar.mockImplementation(async () => {
        abortController.abort();
        return respostaValida;
      });

      await expect(
        service.priorizar(texto, undefined, abortController.signal),
      ).rejects.toMatchObject({ status: 499 });

      expect(chamadoSave).not.toHaveBeenCalled();
      expect(iaExecucaoSave).not.toHaveBeenCalled();
    });

    it('converte falha de persistência em 503', async () => {
      gerar.mockResolvedValue(respostaValida);
      chamadoSave.mockRejectedValue(new Error('database connection failed'));

      await expect(service.priorizar(texto)).rejects.toMatchObject({
        status: 503,
      });
    });
  });
});
