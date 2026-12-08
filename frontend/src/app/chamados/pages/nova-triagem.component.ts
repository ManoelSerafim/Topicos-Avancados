import { CommonModule } from '@angular/common';
import {
  Component,
  DestroyRef,
  computed,
  inject,
  signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ChamadosApiService } from '../chamados-api.service';
import { PrioridadeDotComponent } from '../components/prioridade-dot.component';
import { ChamadoResponseDto } from '../../core/models/chamados.contracts';
import {
  ErroMapeado,
  isAbortError,
  mapearErroApi,
} from '../../core/services/http-error.mapper';

const TAMANHO_MAX_ANEXO_BYTES = 5 * 1024 * 1024;
const LIMITE_CHARS_TXT = 20000;
const TIPOS_PERMITIDOS = new Set([
  'image/png',
  'image/jpeg',
  'image/webp',
  'text/plain',
]);
const EXTENSOES_PERMITIDAS = ['.png', '.jpg', '.jpeg', '.webp', '.txt'];

type EstadoTriagem = 'idle' | 'loading' | 'success' | 'error' | 'cancelled';

@Component({
  selector: 'app-nova-triagem',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, PrioridadeDotComponent],
  templateUrl: './nova-triagem.component.html',
  styleUrl: './nova-triagem.component.css',
})
export class NovaTriagemComponent {
  private readonly api = inject(ChamadosApiService);
  private readonly destroyRef = inject(DestroyRef);

  private abortController?: AbortController;
  private cronometroId?: ReturnType<typeof setInterval>;

  readonly texto = signal('');
  readonly arquivoSelecionado = signal<File | null>(null);
  readonly erroValidacaoAnexo = signal<string | null>(null);

  readonly estado = signal<EstadoTriagem>('idle');
  readonly segundosDecorridos = signal<number>(0);
  readonly resultado = signal<ChamadoResponseDto | null>(null);
  readonly erroApi = signal<ErroMapeado | null>(null);

  readonly contagemCaracteres = computed(() => this.texto().trim().length);

  readonly textoValido = computed(() => {
    const tamanho = this.contagemCaracteres();
    return tamanho >= 10 && tamanho <= 2000;
  });

  readonly podeEnviar = computed(
    () =>
      this.estado() !== 'loading' &&
      this.textoValido() &&
      !this.erroValidacaoAnexo(),
  );

  constructor() {
    this.destroyRef.onDestroy(() => {
      this.abortController?.abort();
      this.pararCronometro();
    });
  }

  atualizarTexto(valor: string): void {
    this.texto.set(valor);
    if (this.estado() === 'error' || this.estado() === 'cancelled') {
      this.erroApi.set(null);
      this.estado.set('idle');
    }
  }

  async aoSelecionarArquivo(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const arquivo = input.files?.[0] ?? null;
    this.erroValidacaoAnexo.set(null);

    if (!arquivo) {
      return;
    }

    const erro = await this.validarAnexo(arquivo);
    if (erro) {
      this.arquivoSelecionado.set(null);
      this.erroValidacaoAnexo.set(erro);
      input.value = '';
      return;
    }

    this.arquivoSelecionado.set(arquivo);
  }

  removerArquivo(input?: HTMLInputElement): void {
    this.arquivoSelecionado.set(null);
    this.erroValidacaoAnexo.set(null);
    if (input) {
      input.value = '';
    }
  }

  limparFormulario(input?: HTMLInputElement): void {
    if (this.estado() === 'loading') return;
    this.texto.set('');
    this.removerArquivo(input);
    this.resultado.set(null);
    this.erroApi.set(null);
    this.estado.set('idle');
  }

  async enviar(): Promise<void> {
    const textoLimpo = this.texto().trim();
    if (
      this.estado() === 'loading' ||
      textoLimpo.length < 10 ||
      textoLimpo.length > 2000 ||
      this.erroValidacaoAnexo()
    ) {
      return;
    }

    this.abortController = new AbortController();
    this.erroApi.set(null);
    this.estado.set('loading');
    this.iniciarCronometro();

    try {
      const chamado = await this.api.priorizar(
        textoLimpo,
        this.arquivoSelecionado() ?? undefined,
        this.abortController.signal,
      );
      this.resultado.set(chamado);
      this.estado.set('success');
    } catch (error) {
      if (isAbortError(error)) {
        this.estado.set('cancelled');
      } else {
        this.erroApi.set(mapearErroApi(error));
        this.estado.set('error');
      }
    } finally {
      this.pararCronometro();
      this.abortController = undefined;
    }
  }

  cancelar(): void {
    this.abortController?.abort();
  }

  formatarTamanho(bytes: number): string {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  }

  rotuloStatusFluxo(status: ChamadoResponseDto['statusFluxo']): string {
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

  private async validarAnexo(arquivo: File): Promise<string | null> {
    if (arquivo.size > TAMANHO_MAX_ANEXO_BYTES) {
      return 'O arquivo ultrapassou o limite máximo de 5 MB.';
    }

    const nomeLower = arquivo.name.toLowerCase();
    const extensaoValida = EXTENSOES_PERMITIDAS.some((ext) =>
      nomeLower.endsWith(ext),
    );
    const mimeValido = arquivo.type ? TIPOS_PERMITIDOS.has(arquivo.type) : false;

    if (!extensaoValida || (arquivo.type && !mimeValido)) {
      return 'Formato não suportado. Envie PNG, JPEG, WebP ou TXT.';
    }

    if (nomeLower.endsWith('.txt') || arquivo.type === 'text/plain') {
      const conteudo = await arquivo.text();
      if (!conteudo.trim()) {
        return 'O arquivo .txt selecionado está vazio.';
      }
      if (conteudo.length > LIMITE_CHARS_TXT) {
        return 'O arquivo .txt excede o limite de 20.000 caracteres.';
      }
    }

    return null;
  }

  private iniciarCronometro(): void {
    this.pararCronometro();
    const inicio = Date.now();
    this.segundosDecorridos.set(0);
    this.cronometroId = setInterval(() => {
      this.segundosDecorridos.set(
        Number(((Date.now() - inicio) / 1000).toFixed(1)),
      );
    }, 100);
  }

  private pararCronometro(): void {
    if (this.cronometroId) {
      clearInterval(this.cronometroId);
      this.cronometroId = undefined;
    }
  }
}
