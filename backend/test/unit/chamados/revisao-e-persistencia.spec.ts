import {
  BadRequestException,
  ForbiddenException,
  ServiceUnavailableException,
} from '@nestjs/common';

type PrioridadeConcreta = 'BAIXA' | 'MEDIA' | 'ALTA' | 'CRITICA';
type PrioridadeProposta = PrioridadeConcreta | 'REVISAO_HUMANA';
type PerfilUsuario = 'SOLICITANTE' | 'ATENDENTE';

interface RegistroChamado {
  id: string;
  textoOriginal: string;
  anexoNome: string | null;
  anexoTipo: string | null;
  prioridadeProposta: PrioridadeProposta;
  justificativaProposta: string;
  revisaoHumanaObrigatoria: boolean;
  prioridadeConfirmada: PrioridadeConcreta | null;
  justificativaConfirmada: string | null;
  statusFluxo: 'AGUARDANDO_REVISAO' | 'CONFIRMADO' | 'CORRIGIDO' | 'REJEITADO';
  origemUltimaAlteracao: 'IA' | 'REVISAO_HUMANA';
  revisadoPor: string | null;
  observacaoRevisao: string | null;
  divergenciaIa: boolean;
}

interface RevisarPayload {
  acao: 'CONFIRMAR' | 'CORRIGIR' | 'REJEITAR';
  prioridadeConfirmada?: PrioridadeProposta;
  justificativaConfirmada?: string;
  revisor: string;
  observacao?: string;
}

const MIME_PERMITIDOS = new Set([
  'image/png',
  'image/jpeg',
  'image/webp',
  'text/plain',
]);
const PRIORIDADES_CONCRETAS = new Set<PrioridadeConcreta>([
  'BAIXA',
  'MEDIA',
  'ALTA',
  'CRITICA',
]);

function validarAnexoEntrada(arquivo: {
  buffer: Buffer;
  mimetype: string;
  size: number;
}): { nomeLimpo: string; textoDocumento?: string } {
  if (arquivo.size > 5 * 1024 * 1024) {
    throw new BadRequestException('Anexo excede o limite de 5 MB');
  }
  if (!MIME_PERMITIDOS.has(arquivo.mimetype)) {
    throw new BadRequestException('MIME type não suportado');
  }
  if (arquivo.mimetype === 'text/plain') {
    const conteudo = arquivo.buffer.toString('utf8').trim();
    if (!conteudo) {
      throw new BadRequestException('Arquivo .txt não pode estar vazio');
    }
    if (conteudo.length > 20000) {
      throw new BadRequestException(
        'Arquivo .txt excede o limite de 20.000 caracteres',
      );
    }
    return { nomeLimpo: 'anexo.txt', textoDocumento: conteudo };
  }
  return { nomeLimpo: 'anexo-imagem' };
}

async function persistirAposValidacao(
  validarIa: () => Promise<{
    prioridade: PrioridadeProposta;
    justificativa: string;
  }>,
  repositorySave: (registro: RegistroChamado) => Promise<RegistroChamado>,
): Promise<RegistroChamado> {
  const ia = await validarIa();
  if (
    !PRIORIDADES_CONCRETAS.has(ia.prioridade as PrioridadeConcreta) &&
    ia.prioridade !== 'REVISAO_HUMANA'
  ) {
    throw new Error('Saída inválida');
  }

  try {
    return await repositorySave({
      id: '550e8400-e29b-41d4-a716-446655440000',
      textoOriginal: 'Sistema indisponível.',
      anexoNome: null,
      anexoTipo: null,
      prioridadeProposta: ia.prioridade,
      justificativaProposta: ia.justificativa,
      revisaoHumanaObrigatoria:
        ia.prioridade === 'REVISAO_HUMANA' || ia.prioridade === 'CRITICA',
      prioridadeConfirmada: null,
      justificativaConfirmada: null,
      statusFluxo: 'AGUARDANDO_REVISAO',
      origemUltimaAlteracao: 'IA',
      revisadoPor: null,
      observacaoRevisao: null,
      divergenciaIa: false,
    });
  } catch {
    throw new ServiceUnavailableException(
      'Serviço de persistência temporariamente indisponível',
    );
  }
}

function aplicarRevisaoContrato(
  chamado: RegistroChamado,
  payload: RevisarPayload,
  perfil: PerfilUsuario,
): RegistroChamado {
  if (perfil !== 'ATENDENTE') {
    throw new ForbiddenException(
      'Apenas o perfil ATENDENTE pode revisar chamados',
    );
  }

  const revisor = payload.revisor.trim();
  if (revisor.length < 2 || revisor.length > 120) {
    throw new BadRequestException('Revisor inválido');
  }

  if (payload.acao === 'CONFIRMAR') {
    if (chamado.prioridadeProposta === 'REVISAO_HUMANA') {
      throw new BadRequestException(
        'Proibido confirmar quando prioridade proposta é REVISAO_HUMANA',
      );
    }
    return {
      ...chamado,
      statusFluxo: 'CONFIRMADO',
      prioridadeConfirmada: chamado.prioridadeProposta,
      justificativaConfirmada:
        payload.justificativaConfirmada?.trim() ||
        chamado.justificativaProposta,
      divergenciaIa: false,
      origemUltimaAlteracao: 'REVISAO_HUMANA',
      revisadoPor: revisor,
      observacaoRevisao: payload.observacao?.trim() || null,
    };
  }

  if (payload.acao === 'CORRIGIR') {
    if (
      !payload.prioridadeConfirmada ||
      !PRIORIDADES_CONCRETAS.has(
        payload.prioridadeConfirmada as PrioridadeConcreta,
      )
    ) {
      throw new BadRequestException(
        'prioridadeConfirmada deve ser BAIXA, MEDIA, ALTA ou CRITICA',
      );
    }

    return {
      ...chamado,
      statusFluxo: 'CORRIGIDO',
      prioridadeConfirmada: payload.prioridadeConfirmada as PrioridadeConcreta,
      justificativaConfirmada:
        payload.justificativaConfirmada?.trim() ||
        chamado.justificativaProposta,
      divergenciaIa:
        payload.prioridadeConfirmada !== chamado.prioridadeProposta,
      origemUltimaAlteracao: 'REVISAO_HUMANA',
      revisadoPor: revisor,
      observacaoRevisao: payload.observacao?.trim() || null,
    };
  }

  const observacao = payload.observacao?.trim();
  if (!observacao) {
    throw new BadRequestException(
      'Observação obrigatória ao rejeitar um chamado',
    );
  }

  return {
    ...chamado,
    statusFluxo: 'REJEITADO',
    divergenciaIa: true,
    origemUltimaAlteracao: 'REVISAO_HUMANA',
    revisadoPor: revisor,
    observacaoRevisao: observacao,
  };
}

describe('Contratos de Revisão Humana, Anexo TXT e Persistência (CONTRATOS.md)', () => {
  describe('Validação de anexo text/plain', () => {
    it('aceita arquivo .txt válido até 20.000 caracteres', () => {
      const res = validarAnexoEntrada({
        buffer: Buffer.from('Log de erro 503 no servidor'),
        mimetype: 'text/plain',
        size: 120,
      });
      expect(res.textoDocumento).toContain('erro 503');
    });

    it('rejeita arquivo .txt vazio e acima de 20.000 caracteres', () => {
      expect(() =>
        validarAnexoEntrada({
          buffer: Buffer.from('   \n  '),
          mimetype: 'text/plain',
          size: 6,
        }),
      ).toThrow(BadRequestException);

      expect(() =>
        validarAnexoEntrada({
          buffer: Buffer.from('a'.repeat(20001)),
          mimetype: 'text/plain',
          size: 20001,
        }),
      ).toThrow(BadRequestException);
    });
  });

  describe('Persistência controlada e falha de banco', () => {
    it('não chama repository.save quando validação de IA falha', async () => {
      const saveSpy = jest.fn();

      await expect(
        persistirAposValidacao(
          () => Promise.reject(new Error('JSON inválido')),
          saveSpy,
        ),
      ).rejects.toThrow('JSON inválido');

      expect(saveSpy).not.toHaveBeenCalled();
    });

    it('retorna 503 sem vazar SQL ou detalhes internos quando TypeORM falha ao salvar', async () => {
      const saveSpy = jest
        .fn()
        .mockRejectedValue(
          new Error(
            'QueryFailedError: INSERT INTO chamados VALUES ($1) ECONNREFUSED',
          ),
        );

      let erroCapturado: unknown;
      try {
        await persistirAposValidacao(
          () =>
            Promise.resolve({
              prioridade: 'CRITICA',
              justificativa: 'Indisponibilidade ampla.',
            }),
          saveSpy,
        );
      } catch (err) {
        erroCapturado = err;
      }

      expect(erroCapturado).toBeInstanceOf(ServiceUnavailableException);
      const mensagem = (erroCapturado as ServiceUnavailableException).message;
      expect(mensagem).not.toContain('INSERT INTO');
      expect(mensagem).not.toContain('QueryFailedError');
    });
  });

  describe('Regras de revisão humana (PATCH /chamados/:id/revisao)', () => {
    const baseCritica: RegistroChamado = {
      id: '550e8400-e29b-41d4-a716-446655440000',
      textoOriginal: 'Folha fora do ar.',
      anexoNome: null,
      anexoTipo: null,
      prioridadeProposta: 'CRITICA',
      justificativaProposta: 'Indisponibilidade ampla.',
      revisaoHumanaObrigatoria: true,
      prioridadeConfirmada: null,
      justificativaConfirmada: null,
      statusFluxo: 'AGUARDANDO_REVISAO',
      origemUltimaAlteracao: 'IA',
      revisadoPor: null,
      observacaoRevisao: null,
      divergenciaIa: false,
    };

    const baseRevisao: RegistroChamado = {
      ...baseCritica,
      prioridadeProposta: 'REVISAO_HUMANA',
    };

    it('permite CONFIRMAR prioridade concreta sem divergência', () => {
      const atualizado = aplicarRevisaoContrato(
        baseCritica,
        { acao: 'CONFIRMAR', revisor: 'Ana Souza' },
        'ATENDENTE',
      );
      expect(atualizado.statusFluxo).toBe('CONFIRMADO');
      expect(atualizado.prioridadeConfirmada).toBe('CRITICA');
      expect(atualizado.divergenciaIa).toBe(false);
    });

    it('bloqueia CONFIRMAR quando prioridadeProposta for REVISAO_HUMANA', () => {
      expect(() =>
        aplicarRevisaoContrato(
          baseRevisao,
          { acao: 'CONFIRMAR', revisor: 'Ana Souza' },
          'ATENDENTE',
        ),
      ).toThrow(BadRequestException);
    });

    it('calcula divergenciaIa em CORRIGIR e exige observação em REJEITAR', () => {
      const corrigido = aplicarRevisaoContrato(
        baseRevisao,
        {
          acao: 'CORRIGIR',
          prioridadeConfirmada: 'ALTA',
          revisor: 'Ana Souza',
        },
        'ATENDENTE',
      );
      expect(corrigido.statusFluxo).toBe('CORRIGIDO');
      expect(corrigido.divergenciaIa).toBe(true);

      expect(() =>
        aplicarRevisaoContrato(
          baseCritica,
          { acao: 'REJEITAR', revisor: 'Ana Souza', observacao: '   ' },
          'ATENDENTE',
        ),
      ).toThrow(BadRequestException);

      const rejeitado = aplicarRevisaoContrato(
        baseCritica,
        {
          acao: 'REJEITAR',
          revisor: 'Ana Souza',
          observacao: 'Chamado duplicado.',
        },
        'ATENDENTE',
      );
      expect(rejeitado.statusFluxo).toBe('REJEITADO');
      expect(rejeitado.divergenciaIa).toBe(true);
    });

    it('bloqueia com 403 Forbidden quando perfil for SOLICITANTE', () => {
      expect(() =>
        aplicarRevisaoContrato(
          baseCritica,
          { acao: 'CONFIRMAR', revisor: 'Ana Souza' },
          'SOLICITANTE',
        ),
      ).toThrow(ForbiddenException);
    });
  });
});
