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

    return this.parseJsonResponse<ChamadoResponseDto>(response);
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
    return this.parseJsonResponse<ListarChamadosResponseDto>(response);
  }

  async buscarPorId(id: string): Promise<ChamadoResponseDto> {
    if (this.sessao.modoMock()) {
      return this.mockStore.buscarPorId(id);
    }

    const response = await fetch(
      `${this.baseUrl}/chamados/${encodeURIComponent(id)}`,
      { method: 'GET' },
    );
    return this.parseJsonResponse<ChamadoResponseDto>(response);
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

    return this.parseJsonResponse<ChamadoResponseDto>(response);
  }

  async obterResumoObservabilidade(): Promise<ObservabilidadeResumoDto> {
    if (this.sessao.modoMock()) {
      return this.mockStore.obterResumoObservabilidade();
    }

    const response = await fetch(`${this.baseUrl}/observabilidade/resumo`, {
      method: 'GET',
    });
    return this.parseJsonResponse<ObservabilidadeResumoDto>(response);
  }

  async obterStatusIngestaoRag(): Promise<RagIngestaoStatusDto> {
    if (this.sessao.modoMock()) {
      return this.mockStore.obterStatusIngestaoRag();
    }

    const response = await fetch(`${this.baseUrl}/rag/ingestao/status`, {
      method: 'GET',
    });
    return this.parseJsonResponse<RagIngestaoStatusDto>(response);
  }

  async executarIngestaoRag(): Promise<RagIngestaoResultadoDto> {
    if (this.sessao.modoMock()) {
      return this.mockStore.executarIngestaoRag();
    }

    const response = await fetch(`${this.baseUrl}/rag/ingestao`, {
      method: 'POST',
    });
    return this.parseJsonResponse<RagIngestaoResultadoDto>(response);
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
