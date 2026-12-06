import { CommonModule } from '@angular/common';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ChamadosApiService } from '../chamados-api.service';
import { PrioridadeDotComponent } from '../components/prioridade-dot.component';
import {
  ChamadoResponseDto,
  ChamadoStatusFluxo,
  PrioridadeProposta,
} from '../../core/models/chamados.contracts';
import {
  ErroMapeado,
  mapearErroApi,
} from '../../core/services/http-error.mapper';

@Component({
  selector: 'app-fila-chamados',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, PrioridadeDotComponent],
  templateUrl: './fila-chamados.component.html',
  styleUrl: './fila-chamados.component.css',
})
export class FilaChamadosComponent implements OnInit {
  private readonly api = inject(ChamadosApiService);

  readonly carregando = signal(true);
  readonly erro = signal<ErroMapeado | null>(null);
  readonly itens = signal<ChamadoResponseDto[]>([]);
  readonly total = signal(0);

  readonly filtroStatus = signal<ChamadoStatusFluxo | ''>('');
  readonly filtroPrioridade = signal<PrioridadeProposta | ''>('');
  readonly apenasRevisaoObrigatoria = signal(false);
  readonly pagina = signal(1);
  readonly limite = 20;

  readonly totalPendentes = computed(
    () =>
      this.itens().filter((i) => i.statusFluxo === 'AGUARDANDO_REVISAO').length,
  );
  readonly totalConfirmados = computed(
    () => this.itens().filter((i) => i.statusFluxo === 'CONFIRMADO').length,
  );
  readonly totalDivergencias = computed(
    () => this.itens().filter((i) => i.divergenciaIa).length,
  );

  readonly temProximaPagina = computed(
    () => this.pagina() * this.limite < this.total(),
  );

  ngOnInit(): void {
    void this.buscar();
  }

  async buscar(): Promise<void> {
    this.carregando.set(true);
    this.erro.set(null);

    try {
      const resposta = await this.api.listar({
        status: this.filtroStatus() || undefined,
        prioridade: this.filtroPrioridade() || undefined,
        revisaoObrigatoria: this.apenasRevisaoObrigatoria() ? true : undefined,
        pagina: this.pagina(),
        limite: this.limite,
      });
      this.itens.set(resposta.itens);
      this.total.set(resposta.total);
    } catch (error) {
      this.erro.set(mapearErroApi(error));
    } finally {
      this.carregando.set(false);
    }
  }

  aplicarFiltros(): void {
    this.pagina.set(1);
    void this.buscar();
  }

  mudarPagina(delta: number): void {
    const proxima = this.pagina() + delta;
    if (proxima < 1) return;
    if (delta > 0 && !this.temProximaPagina()) return;
    this.pagina.set(proxima);
    void this.buscar();
  }
}
