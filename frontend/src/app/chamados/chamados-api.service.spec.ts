import { TestBed } from '@angular/core/testing';
import { ChamadosApiService } from './chamados-api.service';
import { ChamadoResponseDto } from '../core/models/chamados.contracts';
import { HttpApiError } from '../core/services/http-error.mapper';
import { PerfilSessaoService } from '../core/services/perfil-sessao.service';

const CHAMADO_FAKE: ChamadoResponseDto = {
  id: '550e8400-e29b-41d4-a716-446655440000',
  textoOriginal: 'Sistema fora do ar para toda a empresa.',
  anexo: null,
  prioridadeProposta: 'CRITICA',
  justificativaProposta: 'Indisponibilidade ampla.',
  revisaoHumanaObrigatoria: true,
  prioridadeConfirmada: null,
  justificativaConfirmada: null,
  statusFluxo: 'AGUARDANDO_REVISAO',
  origemUltimaAlteracao: 'IA',
  revisadoPor: null,
  observacaoRevisao: null,
  divergenciaIa: false,
  fontesRag: [],
  modeloUtilizado: 'qwen2.5:0.5b',
  versaoPrompt: 'priorizacao-v1',
  criadoEm: '2026-12-06T16:40:00.000Z',
  atualizadoEm: '2026-12-06T16:40:00.000Z',
  revisadoEm: null,
};

describe('ChamadosApiService', () => {
  let service: ChamadosApiService;

  beforeEach(() => {
    TestBed.configureTestingModule({});
    const sessao = TestBed.inject(PerfilSessaoService);
    sessao.modoMock.set(false);
    service = TestBed.inject(ChamadosApiService);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('deve enviar JSON quando priorizar sem anexo e repassar AbortSignal', async () => {
    const controller = new AbortController();
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(JSON.stringify(CHAMADO_FAKE), {
        status: 201,
        headers: { 'Content-Type': 'application/json' },
      }),
    );

    const result = await service.priorizar(
      'Sistema fora do ar para toda a empresa.',
      undefined,
      controller.signal,
    );

    expect(result.id).toBe(CHAMADO_FAKE.id);
    expect(fetchSpy).toHaveBeenCalledTimes(1);
    const [url, init] = fetchSpy.mock.calls[0];
    expect(url).toBe('http://localhost:3000/chamados/priorizar');
    expect(init?.method).toBe('POST');
    expect(init?.signal).toBe(controller.signal);
    expect(init?.headers).toEqual({ 'Content-Type': 'application/json' });
    expect(init?.body).toBe(
      JSON.stringify({ texto: 'Sistema fora do ar para toda a empresa.' }),
    );
  });

  it('deve enviar FormData quando priorizar com arquivo anexo', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(JSON.stringify(CHAMADO_FAKE), {
        status: 201,
        headers: { 'Content-Type': 'application/json' },
      }),
    );

    const file = new File(['conteudo'], 'erro.txt', { type: 'text/plain' });
    await service.priorizar('Erro ao importar planilha no sistema.', file);

    const [, init] = fetchSpy.mock.calls[0];
    expect(init?.body).toBeInstanceOf(FormData);
    const formData = init?.body as FormData;
    expect(formData.get('texto')).toBe('Erro ao importar planilha no sistema.');
    expect(formData.get('arquivo')).toBe(file);
  });

  it('deve serializar query params ao listar chamados', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(JSON.stringify({ itens: [CHAMADO_FAKE], total: 1 }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    );

    const res = await service.listar({
      status: 'AGUARDANDO_REVISAO',
      prioridade: 'CRITICA',
      revisaoObrigatoria: true,
      pagina: 2,
      limite: 10,
    });

    expect(res.total).toBe(1);
    expect(fetchSpy.mock.calls[0][0]).toBe(
      'http://localhost:3000/chamados?status=AGUARDANDO_REVISAO&prioridade=CRITICA&revisaoObrigatoria=true&pagina=2&limite=10',
    );
  });

  it('deve enviar header x-perfil-usuario ao revisar e lançar HttpApiError em 403/502', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(
        JSON.stringify({ statusCode: 403, message: 'Acesso negado' }),
        { status: 403, headers: { 'Content-Type': 'application/json' } },
      ),
    );

    await expect(
      service.revisar(
        CHAMADO_FAKE.id,
        { acao: 'CONFIRMAR', revisor: 'Ana Souza' },
        'SOLICITANTE',
      ),
    ).rejects.toBeInstanceOf(HttpApiError);

    expect(fetchSpy.mock.calls[0][1]?.headers).toEqual({
      'Content-Type': 'application/json',
      'x-perfil-usuario': 'SOLICITANTE',
    });
  });

  it('deve normalizar fontesRag null vindo do PostgreSQL para array vazio', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(
        JSON.stringify({ ...CHAMADO_FAKE, fontesRag: null, anexo: null }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      ),
    );

    const resultado = await service.buscarPorId(CHAMADO_FAKE.id);
    expect(resultado.fontesRag).toEqual([]);
    expect(resultado.anexo).toBeNull();
  });
});
