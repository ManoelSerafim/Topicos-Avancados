import { Injectable, inject } from '@angular/core';
import { environment } from '../../environments/environment';
import {
  ChamadoResponseDto,
  ListarChamadosFiltro,
  ListarChamadosResponseDto,
  ObservabilidadeResumoDto,
  PerfilUsuario,
  RagIngestaoResultadoDto,
  RagIngestaoStatusDto,
  RevisarChamadoPayload,
} from '../core/models/chamados.contracts';
import { HttpApiError } from '../core/services/http-error.mapper';
import { PerfilSessaoService } from '../core/services/perfil-sessao.service';
import { ChamadosMockStore } from './chamados-mock.store';

@Injectable({ providedIn: 'root' })
export class ChamadosApiService {
  private readonly sessao = inject(PerfilSessaoService);
  private readonly mockStore = new ChamadosMockStore();
  private readonly baseUrl = environment.apiUrl;

  async priorizar(
    texto: string,
    arquivo?: File,
    signal?: AbortSignal,
  ): Promise<ChamadoResponseDto> {
    if (this.sessao.modoMock()) {
      return this.mockStore.priorizar(texto, arquivo, signal);
    }

    let body: BodyInit;
    const headers: Record<string, string> = {};

    if (arquivo) {
      const formData = new FormData();
      formData.append('texto', texto);
      formData.append('arquivo', arquivo);
      body = formData;
    } else {
      headers['Content-Type'] = 'application/json';
      body = JSON.stringify({ texto });
    }

    const response = await fetch(`${this.baseUrl}/chamados/priorizar`, {
      method: 'POST',
      headers,
      body,
      signal,
    });

    return this.normalizarChamado(
      await this.parseJsonResponse<Record<string, unknown>>(response),
    );
  }

  async listar(filtros?: ListarChamadosFiltro): Promise<ListarChamadosResponseDto> {
    if (this.sessao.modoMock()) {
      return this.mockStore.listar(filtros);
    }

    const params = new URLSearchParams();
    if (filtros?.status) {
      params.set('status', filtros.status);
    }
    if (filtros?.prioridade) {
      params.set('prioridade', filtros.prioridade);
    }
    if (typeof filtros?.revisaoObrigatoria === 'boolean') {
      params.set('revisaoObrigatoria', String(filtros.revisaoObrigatoria));
    }
    if (filtros?.pagina !== undefined) {
      params.set('pagina', String(filtros.pagina));
    }
    if (filtros?.limite !== undefined) {
      params.set('limite', String(filtros.limite));
    }

    const query = params.toString();
    const url = query
      ? `${this.baseUrl}/chamados?${query}`
      : `${this.baseUrl}/chamados`;

    const response = await fetch(url, { method: 'GET' });
    const data = await this.parseJsonResponse<{
      itens?: Record<string, unknown>[];
      total?: number;
    }>(response);
    const itens = Array.isArray(data.itens)
      ? data.itens.map((item) => this.normalizarChamado(item))
      : [];

    return {
      itens,
      total: typeof data.total === 'number' ? data.total : itens.length,
    };
  }

  async buscarPorId(id: string): Promise<ChamadoResponseDto> {
    if (this.sessao.modoMock()) {
      return this.mockStore.buscarPorId(id);
    }

    const response = await fetch(
      `${this.baseUrl}/chamados/${encodeURIComponent(id)}`,
      { method: 'GET' },
    );
    return this.normalizarChamado(
      await this.parseJsonResponse<Record<string, unknown>>(response),
    );
  }

  async revisar(
    id: string,
    payload: RevisarChamadoPayload,
    perfil: PerfilUsuario,
  ): Promise<ChamadoResponseDto> {
    if (this.sessao.modoMock()) {
      return this.mockStore.revisar(id, payload, perfil);
    }

    const response = await fetch(
      `${this.baseUrl}/chamados/${encodeURIComponent(id)}/revisao`,
      {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          'x-perfil-usuario': perfil,
        },
        body: JSON.stringify(payload),
      },
    );

    return this.normalizarChamado(
      await this.parseJsonResponse<Record<string, unknown>>(response),
    );
  }

  async obterResumoObservabilidade(): Promise<ObservabilidadeResumoDto> {
    if (this.sessao.modoMock()) {
      return this.mockStore.obterResumoObservabilidade();
    }

    const response = await fetch(`${this.baseUrl}/observabilidade/resumo`, {
      method: 'GET',
    });
    const data =
      await this.parseJsonResponse<Partial<ObservabilidadeResumoDto>>(response);
    return {
      totalExecucoes: data.totalExecucoes ?? 0,
      taxaValidacaoOk: data.taxaValidacaoOk ?? 0,
      duracaoMediaMs: data.duracaoMediaMs ?? 0,
      taxaDivergenciaIa: data.taxaDivergenciaIa ?? 0,
      errosPorCategoria: data.errosPorCategoria ?? {},
    };
  }

  async obterStatusIngestaoRag(): Promise<RagIngestaoStatusDto> {
    if (this.sessao.modoMock()) {
      return this.mockStore.obterStatusIngestaoRag();
    }

    const response = await fetch(`${this.baseUrl}/rag/ingestao/status`, {
      method: 'GET',
    });
    const data =
      await this.parseJsonResponse<Partial<RagIngestaoStatusDto>>(response);
    return {
      documentos: data.documentos ?? 0,
      trechos: data.trechos ?? 0,
      fontes: Array.isArray(data.fontes) ? data.fontes : [],
    };
  }

  async executarIngestaoRag(): Promise<RagIngestaoResultadoDto> {
    if (this.sessao.modoMock()) {
      return this.mockStore.executarIngestaoRag();
    }

    const response = await fetch(`${this.baseUrl}/rag/ingestao`, {
      method: 'POST',
    });
    const data =
      await this.parseJsonResponse<Partial<RagIngestaoResultadoDto>>(response);
    return {
      documentosProcessados: data.documentosProcessados ?? 0,
      documentosIgnorados: data.documentosIgnorados ?? 0,
      trechosGerados: data.trechosGerados ?? 0,
      erros: Array.isArray(data.erros) ? data.erros : [],
    };
  }

  private normalizarChamado(raw: Record<string, unknown>): ChamadoResponseDto {
    const prioridadeProposta = (raw['prioridadeProposta'] ??
      raw['prioridade'] ??
      'REVISAO_HUMANA') as ChamadoResponseDto['prioridadeProposta'];
    const justificativaProposta = String(
      raw['justificativaProposta'] ?? raw['justificativa'] ?? '',
    );
    const agora = new Date().toISOString();

    return {
      id: String(raw['id'] ?? ''),
      textoOriginal: String(raw['textoOriginal'] ?? raw['texto'] ?? ''),
      anexo: (raw['anexo'] as ChamadoResponseDto['anexo']) ?? null,
      prioridadeProposta,
      justificativaProposta,
      revisaoHumanaObrigatoria:
        typeof raw['revisaoHumanaObrigatoria'] === 'boolean'
          ? raw['revisaoHumanaObrigatoria']
          : prioridadeProposta === 'REVISAO_HUMANA' ||
            prioridadeProposta === 'CRITICA',
      prioridadeConfirmada:
        (raw['prioridadeConfirmada'] as ChamadoResponseDto['prioridadeConfirmada']) ??
        null,
      justificativaConfirmada:
        typeof raw['justificativaConfirmada'] === 'string'
          ? raw['justificativaConfirmada']
          : null,
      statusFluxo:
        (raw['statusFluxo'] as ChamadoResponseDto['statusFluxo']) ??
        'AGUARDANDO_REVISAO',
      origemUltimaAlteracao:
        (raw['origemUltimaAlteracao'] as ChamadoResponseDto['origemUltimaAlteracao']) ??
        'IA',
      revisadoPor:
        typeof raw['revisadoPor'] === 'string' ? raw['revisadoPor'] : null,
      observacaoRevisao:
        typeof raw['observacaoRevisao'] === 'string'
          ? raw['observacaoRevisao']
          : null,
      divergenciaIa: Boolean(raw['divergenciaIa']),
      fontesRag: Array.isArray(raw['fontesRag'])
        ? (raw['fontesRag'] as ChamadoResponseDto['fontesRag'])
        : [],
      modeloUtilizado: String(
        raw['modeloUtilizado'] ?? raw['modelo'] ?? 'não informado',
      ),
      versaoPrompt: String(raw['versaoPrompt'] ?? 'priorizacao-v1'),
      criadoEm: String(raw['criadoEm'] ?? agora),
      atualizadoEm: String(raw['atualizadoEm'] ?? raw['criadoEm'] ?? agora),
      revisadoEm:
        typeof raw['revisadoEm'] === 'string' ? raw['revisadoEm'] : null,
    };
  }

  private async parseJsonResponse<T>(response: Response): Promise<T> {
    if (response.ok) {
      return (await response.json()) as T;
    }

    let serverMessage: string | undefined;
    try {
      const payload = (await response.json()) as {
        message?: string | string[];
      };
      if (Array.isArray(payload.message)) {
        serverMessage = payload.message.join(' ');
      } else if (typeof payload.message === 'string') {
        serverMessage = payload.message;
      }
    } catch {
      serverMessage = undefined;
    }

    throw new HttpApiError(
      response.status,
      `HTTP ${response.status}`,
      serverMessage,
    );
  }
}
