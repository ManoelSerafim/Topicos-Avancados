import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { ChamadosApiService } from '../chamados-api.service';
import { ChamadoResponseDto } from '../../core/models/chamados.contracts';
import { NovaTriagemComponent } from './nova-triagem.component';

const RESPOSTA_CRITICA: ChamadoResponseDto = {
  id: '550e8400-e29b-41d4-a716-446655440000',
  textoOriginal: 'Sistema de folha de pagamento fora do ar para toda a empresa.',
  anexo: null,
  prioridadeProposta: 'CRITICA',
  justificativaProposta: 'Indisponibilidade ampla relatada no chamado.',
  revisaoHumanaObrigatoria: true,
  prioridadeConfirmada: null,
  justificativaConfirmada: null,
  statusFluxo: 'AGUARDANDO_REVISAO',
  origemUltimaAlteracao: 'IA',
  revisadoPor: null,
  observacaoRevisao: null,
  divergenciaIa: false,
  fontesRag: [
    {
      documentoId: 'doc-1',
      origem: 'regras-priorizacao.md',
      titulo: 'Critérios de Indisponibilidade Crítica',
      trechoId: 'trecho-01',
    },
  ],
  modeloUtilizado: 'qwen2.5:0.5b',
  versaoPrompt: 'priorizacao-v1',
  criadoEm: '2026-12-06T16:40:00.000Z',
  atualizadoEm: '2026-12-06T16:40:00.000Z',
  revisadoEm: null,
};

describe('NovaTriagemComponent', () => {
  const apiStub = {
    priorizar: vi.fn(),
  };

  beforeEach(async () => {
    apiStub.priorizar.mockReset();

    await TestBed.configureTestingModule({
      imports: [NovaTriagemComponent],
      providers: [
        provideRouter([]),
        { provide: ChamadosApiService, useValue: apiStub },
      ],
    }).compileComponents();
  });

  it('deve impedir envio quando texto tiver menos de 10 caracteres', async () => {
    const fixture = TestBed.createComponent(NovaTriagemComponent);
    const comp = fixture.componentInstance;

    comp.atualizarTexto('Curto');
    fixture.detectChanges();
    await comp.enviar();

    expect(comp.podeEnviar()).toBe(false);
    expect(apiStub.priorizar).not.toHaveBeenCalled();
  });

  it('deve rejeitar arquivo maior que 5 MB na pré-validação', async () => {
    const fixture = TestBed.createComponent(NovaTriagemComponent);
    const comp = fixture.componentInstance;

    const grande = new File(['x'], 'grande.png', { type: 'image/png' });
    Object.defineProperty(grande, 'size', { value: 6 * 1024 * 1024 });

    await comp.aoSelecionarArquivo({
      target: { files: [grande], value: 'fake' },
    } as unknown as Event);

    expect(comp.arquivoSelecionado()).toBeNull();
    expect(comp.erroValidacaoAnexo()).toContain('5 MB');
  });

  it('deve exibir prioridade proposta, revisão obrigatória e fontes RAG após sucesso', async () => {
    apiStub.priorizar.mockResolvedValue(RESPOSTA_CRITICA);

    const fixture = TestBed.createComponent(NovaTriagemComponent);
    const comp = fixture.componentInstance;
    comp.atualizarTexto(
      'Sistema de folha de pagamento fora do ar para toda a empresa.',
    );
    await comp.enviar();
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    expect(comp.estado()).toBe('success');
    expect(el.textContent).toContain('Crítica');
    expect(el.textContent).toContain('Revisão obrigatória');
    expect(el.textContent).toContain('Critérios de Indisponibilidade Crítica');
  });

  it('deve transicionar para estado cancelled quando usuário cancelar via AbortController', async () => {
    apiStub.priorizar.mockImplementation(
      (_texto: string, _arquivo?: File, signal?: AbortSignal) =>
        new Promise((_resolve, reject) => {
          signal?.addEventListener('abort', () => {
            reject(new DOMException('Cancelado', 'AbortError'));
          });
        }),
    );

    const fixture = TestBed.createComponent(NovaTriagemComponent);
    const comp = fixture.componentInstance;
    comp.atualizarTexto('Sistema indisponível para todo o setor financeiro.');

    const envioPromise = comp.enviar();
    expect(comp.estado()).toBe('loading');

    comp.cancelar();
    await envioPromise;
    fixture.detectChanges();

    expect(comp.estado()).toBe('cancelled');
    expect((fixture.nativeElement as HTMLElement).textContent).toContain(
      'Análise cancelada',
    );
  });
});
