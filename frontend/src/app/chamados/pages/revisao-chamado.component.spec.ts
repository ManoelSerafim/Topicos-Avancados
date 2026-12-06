import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { ChamadosApiService } from '../chamados-api.service';
import { ChamadoResponseDto } from '../../core/models/chamados.contracts';
import { PerfilSessaoService } from '../../core/services/perfil-sessao.service';
import { RevisaoChamadoComponent } from './revisao-chamado.component';

const CHAMADO_REVISAO_HUMANA: ChamadoResponseDto = {
  id: '8f19c210-4b22-41e0-9a10-12ab34cd5678',
  textoOriginal:
    'A integração com o módulo acadêmico parou de sincronizar as notas desde ontem.',
  anexo: { nome: 'log.txt', mimeType: 'text/plain' },
  prioridadeProposta: 'REVISAO_HUMANA',
  justificativaProposta: 'Impacto não especificado no relato.',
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
  criadoEm: '2026-12-06T15:12:00.000Z',
  atualizadoEm: '2026-12-06T15:12:00.000Z',
  revisadoEm: null,
};

describe('RevisaoChamadoComponent', () => {
  const apiStub = {
    buscarPorId: vi.fn(),
    revisar: vi.fn(),
  };

  beforeEach(async () => {
    apiStub.buscarPorId.mockReset();
    apiStub.revisar.mockReset();
    apiStub.buscarPorId.mockResolvedValue(CHAMADO_REVISAO_HUMANA);

    await TestBed.configureTestingModule({
      imports: [RevisaoChamadoComponent],
      providers: [
        provideRouter([]),
        { provide: ChamadosApiService, useValue: apiStub },
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: {
              paramMap: convertToParamMap({ id: CHAMADO_REVISAO_HUMANA.id }),
            },
          },
        },
      ],
    }).compileComponents();
  });

  it('deve bloquear ação Confirmar quando prioridadeProposta for REVISAO_HUMANA', async () => {
    const sessao = TestBed.inject(PerfilSessaoService);
    sessao.definirPerfil('ATENDENTE');

    const fixture = TestBed.createComponent(RevisaoChamadoComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    const comp = fixture.componentInstance;
    expect(comp.confirmarBloqueado()).toBe(true);
    expect(comp.acao()).toBe('CORRIGIR');

    comp.selecionarAcao('CONFIRMAR');
    expect(comp.acao()).toBe('CORRIGIR');
  });

  it('deve exigir observação ao escolher Rejeitar e impedir envio como Solicitante', async () => {
    const sessao = TestBed.inject(PerfilSessaoService);
    sessao.definirPerfil('SOLICITANTE');

    const fixture = TestBed.createComponent(RevisaoChamadoComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    const comp = fixture.componentInstance;
    comp.revisor.set('Ana Souza');
    expect(comp.formularioValido()).toBe(false);

    sessao.definirPerfil('ATENDENTE');
    comp.selecionarAcao('REJEITAR');
    comp.observacao.set('');
    expect(comp.formularioValido()).toBe(false);

    comp.observacao.set('Chamado duplicado.');
    expect(comp.formularioValido()).toBe(true);
  });
});
