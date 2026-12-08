jest.mock('@nestjs/axios', () => ({
  HttpService: class MockHttpService {},
}));

jest.mock('@nestjs/config', () => ({
  ConfigService: class MockConfigService {},
}));

import { HttpService } from '@nestjs/axios';
import { Test } from '@nestjs/testing';
import { ConfigService } from '@nestjs/config';
import { OllamaProvider } from '../../../src/ia/providers/ollama.provider';

describe('OllamaProvider', () => {
  const post = jest.fn();
  let provider: OllamaProvider;

  beforeEach(async () => {
    post.mockReset().mockResolvedValue({
      data: {
        model: 'modelo-controlado',
        message: { content: '{"prioridade":"ALTA"}' },
        prompt_eval_count: 12,
        eval_count: 5,
      },
    });

    const moduleRef = await Test.createTestingModule({
      providers: [
        OllamaProvider,
        {
          provide: HttpService,
          useValue: { axiosRef: { post } },
        },
        {
          provide: ConfigService,
          useValue: {
            getOrThrow: jest.fn((key: string) =>
              key === 'OLLAMA_BASE_URL'
                ? 'http://ollama:11434'
                : 'modelo-controlado',
            ),
            get: jest.fn(() => '30000'),
          },
        },
      ],
    }).compile();

    provider = moduleRef.get(OllamaProvider);
  });

  it('solicita JSON ao Ollama para geração de texto', async () => {
    await provider.gerar({
      mensagem: 'Classifique este chamado.',
      format: 'json',
    });

    expect(post).toHaveBeenCalledWith(
      'http://ollama:11434/api/chat',
      expect.objectContaining({ format: 'json' }),
      expect.any(Object),
    );
  });

  it('solicita JSON ao Ollama para análise de imagem', async () => {
    await provider.analisarArquivo({
      prompt: 'Classifique este chamado.',
      imagemBase64: 'aW1hZ2Vt',
      format: 'json',
    });

    expect(post).toHaveBeenCalledWith(
      'http://ollama:11434/api/chat',
      expect.objectContaining({ format: 'json' }),
      expect.any(Object),
    );
  });

  it('não força JSON em chamadas de geração sem formato solicitado', async () => {
    await provider.gerar({ mensagem: 'Classifique esta categoria.' });

    expect(post.mock.calls[0][1]).not.toHaveProperty('format');
  });
});
