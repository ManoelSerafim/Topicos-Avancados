import { CommonModule } from '@angular/common';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { ChamadosApiService } from '../chamados-api.service';
import { PrioridadeDotComponent } from '../components/prioridade-dot.component';
import {
  AcaoRevisao,
  ChamadoPrioridade,
  ChamadoResponseDto,
  RevisarChamadoPayload,
} from '../../core/models/chamados.contracts';
import {
  ErroMapeado,
  mapearErroApi,
} from '../../core/services/http-error.mapper';
import { PerfilSessaoService } from '../../core/services/perfil-sessao.service';

@Component({
  selector: 'app-revisao-chamado',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, PrioridadeDotComponent],
  templateUrl: './revisao-chamado.component.html',
  styleUrl: './revisao-chamado.component.css',
})
export class RevisaoChamadoComponent implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly api = inject(ChamadosApiService);
  protected readonly sessao = inject(PerfilSessaoService);

  readonly prioridadesDisponiveis: ChamadoPrioridade[] = [
    'BAIXA',
    'MEDIA',
    'ALTA',
    'CRITICA',
  ];

  readonly carregando = signal(true);
  readonly salvando = signal(false);
  readonly chamado = signal<ChamadoResponseDto | null>(null);
  readonly erro = signal<ErroMapeado | null>(null);
  readonly sucessoMensagem = signal<string | null>(null);

  readonly acao = signal<AcaoRevisao>('CORRIGIR');
  readonly prioridadeConfirmada = signal<ChamadoPrioridade>('ALTA');
  readonly justificativaConfirmada = signal('');
  readonly revisor = signal('');
  readonly observacao = signal('');

  readonly confirmarBloqueado = computed(
    () => this.chamado()?.prioridadeProposta === 'REVISAO_HUMANA',
  );

  readonly isAtendente = computed(() => this.sessao.perfil() === 'ATENDENTE');

  readonly haveraDivergencia = computed(() => {
    const atual = this.chamado();
    if (!atual) return false;
    if (this.acao() === 'REJEITAR') return true;
    if (this.acao() === 'CONFIRMAR') return false;
    return this.prioridadeConfirmada() !== atual.prioridadeProposta;
  });

  readonly formularioValido = computed(() => {
    if (!this.isAtendente() || this.salvando()) return false;
    const nome = this.revisor().trim();
    if (nome.length < 2 || nome.length > 120) return false;
    if (this.acao() === 'CONFIRMAR' && this.confirmarBloqueado()) return false;
    if (this.acao() === 'REJEITAR' && !this.observacao().trim()) return false;
    return true;
  });

  ngOnInit(): void {
    const id = this.route.snapshot.paramMap.get('id');
    if (id) {
      void this.carregarChamado(id);
    } else {
      this.carregando.set(false);
      this.erro.set({
        codigo: '400',
        titulo: 'Identificador ausente',
        mensagem: 'Selecione um chamado na fila para realizar a revisão.',
      });
    }
  }

  async carregarChamado(id: string): Promise<void> {
    this.carregando.set(true);
    this.erro.set(null);

    try {
      const dados = await this.api.buscarPorId(id);
      this.chamado.set(dados);
      this.inicializarCamposFormulario(dados);
    } catch (error) {
      this.erro.set(mapearErroApi(error));
    } finally {
      this.carregando.set(false);
    }
  }

  selecionarAcao(novaAcao: AcaoRevisao): void {
    if (novaAcao === 'CONFIRMAR' && this.confirmarBloqueado()) {
      return;
    }
    this.acao.set(novaAcao);
    this.erro.set(null);
    this.sucessoMensagem.set(null);
  }

  async enviarRevisao(forcarPerfilAtual = false): Promise<void> {
    const atual = this.chamado();
    if (!atual || this.salvando()) return;
    if (!forcarPerfilAtual && !this.formularioValido()) return;

    this.salvando.set(true);
    this.erro.set(null);
    this.sucessoMensagem.set(null);

    const payload: RevisarChamadoPayload = {
      acao: this.acao(),
      revisor: this.revisor().trim() || 'Solicitante Teste',
      ...(this.acao() === 'CORRIGIR'
        ? {
            prioridadeConfirmada: this.prioridadeConfirmada(),
            justificativaConfirmada:
              this.justificativaConfirmada().trim() || undefined,
          }
        : {}),
      ...(this.acao() === 'CONFIRMAR'
        ? {
            justificativaConfirmada:
              this.justificativaConfirmada().trim() || undefined,
          }
        : {}),
      ...(this.observacao().trim()
        ? { observacao: this.observacao().trim() }
        : {}),
    };

    try {
      const atualizado = await this.api.revisar(
        atual.id,
        payload,
        this.sessao.perfil(),
      );
      this.chamado.set(atualizado);
      this.inicializarCamposFormulario(atualizado);
      this.sucessoMensagem.set('Revisão registrada com sucesso.');
    } catch (error) {
      this.erro.set(mapearErroApi(error));
    } finally {
      this.salvando.set(false);
    }
  }

  rotuloStatus(status: ChamadoResponseDto['statusFluxo']): string {
    switch (status) {
      case 'AGUARDANDO_REVISAO':
        return 'Aguardando revisão';
      case 'CONFIRMADO':
        return 'Confirmado';
      case 'CORRIGIDO':
        return 'Corrigido';
      case 'REJEITADO':
        return 'Rejeitado';
    }
  }

  rotuloPrioridade(prioridade: ChamadoResponseDto['prioridadeProposta']): string {
    switch (prioridade) {
      case 'CRITICA':
        return 'Crítica';
      case 'ALTA':
        return 'Alta';
      case 'MEDIA':
        return 'Média';
      case 'BAIXA':
        return 'Baixa';
      case 'REVISAO_HUMANA':
        return 'Revisão humana';
    }
  }

  private inicializarCamposFormulario(dados: ChamadoResponseDto): void {
    if (dados.prioridadeProposta === 'REVISAO_HUMANA') {
      this.acao.set('CORRIGIR');
      this.prioridadeConfirmada.set(dados.prioridadeConfirmada ?? 'ALTA');
    } else {
      this.acao.set('CONFIRMAR');
      this.prioridadeConfirmada.set(
        dados.prioridadeConfirmada ?? dados.prioridadeProposta,
      );
    }

    this.justificativaConfirmada.set(
      dados.justificativaConfirmada ?? dados.justificativaProposta,
    );
    this.revisor.set(dados.revisadoPor ?? '');
    this.observacao.set(dados.observacaoRevisao ?? '');
  }
}
