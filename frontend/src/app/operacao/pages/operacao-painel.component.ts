import { CommonModule } from '@angular/common';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { ChamadosApiService } from '../../chamados/chamados-api.service';
import {
  ObservabilidadeResumoDto,
  RagIngestaoResultadoDto,
  RagIngestaoStatusDto,
} from '../../core/models/chamados.contracts';
import {
  ErroMapeado,
  mapearErroApi,
} from '../../core/services/http-error.mapper';

@Component({
  selector: 'app-operacao-painel',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './operacao-painel.component.html',
  styleUrl: './operacao-painel.component.css',
})
export class OperacaoPainelComponent implements OnInit {
  private readonly api = inject(ChamadosApiService);

  readonly carregando = signal(true);
  readonly sincronizando = signal(false);
  readonly erro = signal<ErroMapeado | null>(null);

  readonly resumo = signal<ObservabilidadeResumoDto | null>(null);
  readonly ragStatus = signal<RagIngestaoStatusDto | null>(null);
  readonly ultimoResultadoIngestao = signal<RagIngestaoResultadoDto | null>(
    null,
  );

  readonly errosCategoriaLista = computed(() => {
    const erros = this.resumo()?.errosPorCategoria ?? {};
    return [
      { rotulo: 'Timeout', total: erros['TIMEOUT'] ?? 0 },
      { rotulo: 'JSON inválido', total: erros['JSON_INVALIDO'] ?? 0 },
      { rotulo: 'Indisponível', total: erros['INDISPONIVEL'] ?? 0 },
      { rotulo: 'Banco', total: erros['BANCO'] ?? 0 },
    ];
  });

  ngOnInit(): void {
    void this.carregarDados();
  }

  async carregarDados(): Promise<void> {
    this.carregando.set(true);
    this.erro.set(null);

    try {
      const [resumo, rag] = await Promise.all([
        this.api.obterResumoObservabilidade(),
        this.api.obterStatusIngestaoRag(),
      ]);
      this.resumo.set(resumo);
      this.ragStatus.set(rag);
    } catch (error) {
      this.erro.set(mapearErroApi(error));
    } finally {
      this.carregando.set(false);
    }
  }

  async sincronizarDocumentos(): Promise<void> {
    if (this.sincronizando()) return;
    this.sincronizando.set(true);
    this.erro.set(null);

    try {
      const resultado = await this.api.executarIngestaoRag();
      this.ultimoResultadoIngestao.set(resultado);
      const statusAtualizado = await this.api.obterStatusIngestaoRag();
      this.ragStatus.set(statusAtualizado);
    } catch (error) {
      this.erro.set(mapearErroApi(error));
    } finally {
      this.sincronizando.set(false);
    }
  }

  formatarPercentual(valor: number): string {
    return `${(valor * 100).toFixed(1).replace('.', ',')}%`;
  }
}
