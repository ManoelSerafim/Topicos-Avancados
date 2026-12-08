export class HttpApiError extends Error {
  constructor(
    public readonly statusCode: number,
    message: string,
    public readonly serverMessage?: string,
  ) {
    super(message);
    this.name = 'HttpApiError';
  }
}

export interface ErroMapeado {
  codigo: string;
  titulo: string;
  mensagem: string;
}

export function mapearErroApi(error: unknown): ErroMapeado {
  if (error instanceof HttpApiError) {
    switch (error.statusCode) {
      case 400:
        return {
          codigo: '400',
          titulo: 'Entrada inválida',
          mensagem:
            error.serverMessage ||
            'Verifique os dados informados: o texto deve ter entre 10 e 2000 caracteres e a revisão deve respeitar as regras do chamado.',
        };
      case 403:
        return {
          codigo: '403',
          titulo: 'Ação não autorizada',
          mensagem:
            'Apenas usuários com perfil Atendente podem confirmar, corrigir ou rejeitar um chamado.',
        };
      case 404:
        return {
          codigo: '404',
          titulo: 'Chamado não encontrado',
          mensagem: 'O chamado solicitado não existe ou não está mais disponível.',
        };
      case 413:
        return {
          codigo: '413',
          titulo: 'Anexo acima do limite',
          mensagem: 'O arquivo enviado ultrapassou o tamanho máximo permitido de 5 MB.',
        };
      case 415:
        return {
          codigo: '415',
          titulo: 'Formato de arquivo não suportado',
          mensagem: 'Envie apenas arquivos nos formatos PNG, JPEG, WebP ou TXT.',
        };
      case 502:
        return {
          codigo: '502',
          titulo: 'Resposta inválida da IA',
          mensagem:
            'O modelo retornou um formato inválido ou prioridade desconhecida. Nenhum dado foi salvo; tente enviar novamente.',
        };
      case 503:
        return {
          codigo: '503',
          titulo: 'Serviço indisponível',
          mensagem:
            'Não foi possível comunicar com o servidor, o modelo local ou o banco de dados neste momento.',
        };
      case 504:
        return {
          codigo: '504',
          titulo: 'Tempo limite excedido',
          mensagem:
            'A análise demorou mais que o tempo máximo permitido. Nenhum dado foi gravado; tente novamente em instantes.',
        };
      default:
        return {
          codigo: String(error.statusCode),
          titulo: 'Não foi possível concluir a operação',
          mensagem:
            error.serverMessage ||
            'Ocorreu uma falha ao processar a solicitação. Tente novamente.',
        };
    }
  }

  if (error instanceof TypeError) {
    return {
      codigo: '503',
      titulo: 'Servidor indisponível',
      mensagem:
        'Não foi possível conectar à API do backend. Verifique se o serviço está em execução.',
    };
  }

  return {
    codigo: '500',
    titulo: 'Falha inesperada',
    mensagem:
      error instanceof Error && error.message
        ? error.message
        : 'Não foi possível concluir a operação.',
  };
}

export function isAbortError(error: unknown): boolean {
  return (
    (error instanceof DOMException && error.name === 'AbortError') ||
    (error instanceof Error && error.name === 'AbortError')
  );
}
