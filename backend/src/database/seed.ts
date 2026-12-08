
import 'dotenv/config';
import dataSource from './data-source';

async function seed() {
  try {
    await dataSource.initialize();

    console.log('Conectado ao banco de dados. Inserindo chamados...');

    const chamados = [
      {
        id: 'a1111111-1111-4111-8111-111111111111',
        texto_original:
          'O sistema de climatização da sala técnica está apresentando ruídos e funcionamento irregular.',
        prioridade_proposta: 'ALTA',
        justificativa_proposta:
          'O problema pode comprometer as condições de funcionamento dos equipamentos.',
        revisao_humana_obrigatoria: true,
        status_fluxo: 'AGUARDANDO_REVISAO',
        origem_ultima_alteracao: 'IA',
      },
      {
        id: 'a2222222-2222-4222-8222-222222222222',
        texto_original:
          'Uma luminária do corredor está queimada e precisa ser substituída.',
        prioridade_proposta: 'BAIXA',
        justificativa_proposta:
          'A ocorrência é pontual e não apresenta risco imediato significativo.',
        revisao_humana_obrigatoria: false,
        prioridade_confirmada: 'BAIXA',
        justificativa_confirmada:
          'Prioridade mantida após avaliação humana.',
        status_fluxo: 'CONFIRMADO',
        origem_ultima_alteracao: 'REVISAO_HUMANA',
        observacao_revisao: 'Classificação confirmada.',
      },
      {
        id: 'a3333333-3333-4333-8333-333333333333',
        texto_original:
          'Há infiltração de água próxima a uma instalação elétrica.',
        prioridade_proposta: 'MEDIA',
        justificativa_proposta:
          'A ocorrência pode representar risco à instalação elétrica.',
        revisao_humana_obrigatoria: true,
        prioridade_confirmada: 'ALTA',
        justificativa_confirmada:
          'A proximidade com a instalação elétrica exige atendimento prioritário.',
        status_fluxo: 'CORRIGIDO',
        origem_ultima_alteracao: 'REVISAO_HUMANA',
        observacao_revisao:
          'Prioridade alterada de média para alta após avaliação.',
        divergencia_ia: true,
      },
      {
        id: 'a4444444-4444-4444-8444-444444444444',
        texto_original:
          'Solicitação de instalação de um equipamento sem justificativa técnica ou necessidade identificada.',
        prioridade_proposta: 'BAIXA',
        justificativa_proposta:
          'A solicitação não apresenta informações suficientes para caracterizar uma ocorrência de manutenção.',
        revisao_humana_obrigatoria: true,
        status_fluxo: 'REJEITADO',
        origem_ultima_alteracao: 'REVISAO_HUMANA',
        observacao_revisao:
          'Solicitação rejeitada por ausência de justificativa técnica.',
      },
    ];

    for (const chamado of chamados) {
      await dataSource.query(
        `
        INSERT INTO chamados (
          id,
          texto_original,
          prioridade_proposta,
          justificativa_proposta,
          revisao_humana_obrigatoria,
          prioridade_confirmada,
          justificativa_confirmada,
          status_fluxo,
          origem_ultima_alteracao,
          observacao_revisao,
          divergencia_ia,
          modelo_utilizado,
          versao_prompt
        )
        VALUES (
          $1, $2, $3, $4, $5, $6, $7,
          $8, $9, $10, $11, $12, $13
        )
        ON CONFLICT (id) DO NOTHING
        `,
        [
          chamado.id,
          chamado.texto_original,
          chamado.prioridade_proposta,
          chamado.justificativa_proposta,
          chamado.revisao_humana_obrigatoria,
          chamado.prioridade_confirmada ?? null,
          chamado.justificativa_confirmada ?? null,
          chamado.status_fluxo,
          chamado.origem_ultima_alteracao,
          chamado.observacao_revisao ?? null,
          chamado.divergencia_ia ?? false,
          'llama3.2',
          'v1.0',
        ],
      );
    }

    console.log('Seed executada com sucesso!');
    console.log('4 chamados processados.');
  } catch (error) {
    console.error('Erro ao executar seed:', error);
    process.exitCode = 1;
  } finally {
    if (dataSource.isInitialized) {
      await dataSource.destroy();
    }
  }
}

seed();
