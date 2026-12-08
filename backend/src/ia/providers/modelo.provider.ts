export interface GerarRespostaInput {
  mensagem: string;
  signal?: AbortSignal;
  format?: 'json';
}

export interface GerarStreamInput {
  mensagem: string;
  signal?: AbortSignal;
}

export interface AnalisarArquivoInput {
  prompt: string;
  imagemBase64?: string;
  textoDocumento?: string;
  signal?: AbortSignal;
  format?: 'json';
}

export interface AnalisarArquivoOutput {
  resposta: string;
  modelo: string;
  tokensEntrada?: number;
  tokensSaida?: number;
}


export interface GerarRespostaOutput {
  resposta: string;
  modelo: string;
  tokensEntrada?: number;
  tokensSaida?: number;
}

export interface GerarClassificaçãoChamadoInput {
  texto: string;
  imagemBase64?: string;
  textoDocumento?: string;
}

export interface GerarClassificaçãoChamadoOutput {
  texto: string;
  categoria: string;
  prioridade: string;
  justificativa: string;
  resposta: string;
  modelo?: string;
}

export type ModeloRole = 'system' | 'user' | 'assistant';

export interface ModeloMensagem {
  role: ModeloRole;
  content: string;
}
export interface ConversarInput {
  messages: ModeloMensagem[];
}

export interface ModeloProvider {
  gerar(input: GerarRespostaInput): Promise<GerarRespostaOutput>;
  gerarStream(input: GerarStreamInput): AsyncIterable<string>;
  // classificar(
  //   input: GerarClassificaçãoChamadoInput,
  // ): Promise<GerarClassificaçãoChamadoOutput>;
  conversar(input: ConversarInput): Promise<GerarRespostaOutput>;

  analisarArquivo(
    input: AnalisarArquivoInput,
  ): Promise<AnalisarArquivoOutput>;

}

export const MODELO_PROVIDER = Symbol('MODELO_PROVIDER');
