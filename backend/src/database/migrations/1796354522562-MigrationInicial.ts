import { MigrationInterface, QueryRunner } from "typeorm";

export class MigrationInicial1796354522562 implements MigrationInterface {

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`CREATE EXTENSION IF NOT EXISTS vector`);
        await queryRunner.query(`
            CREATE TABLE chamados (
                id uuid PRIMARY KEY,
                texto_original text NOT NULL,
                anexo_nome varchar(255),
                anexo_tipo varchar(100),
                prioridade_proposta varchar(30) NOT NULL,
                justificativa_proposta text NOT NULL,
                revisao_humana_obrigatoria boolean NOT NULL,
                prioridade_confirmada varchar(30),
                justificativa_confirmada text,
                status_fluxo varchar(30) NOT NULL DEFAULT 'AGUARDANDO_REVISAO',
                origem_ultima_alteracao varchar(30) NOT NULL DEFAULT 'IA',
                revisado_por varchar(120),
                observacao_revisao text,
                divergencia_ia boolean NOT NULL DEFAULT false,
                fontes_rag jsonb,
                modelo_utilizado varchar(100) NOT NULL,
                versao_prompt varchar(50) NOT NULL,
                criado_em timestamptz NOT NULL DEFAULT now(),
                atualizado_em timestamptz NOT NULL DEFAULT now(),
                revisado_em timestamptz
            )
        `);

        await queryRunner.query(`
            CREATE FUNCTION atualizar_chamados_atualizado_em()
            RETURNS trigger
            LANGUAGE plpgsql
            AS $$
            BEGIN
                NEW.atualizado_em = now();
                RETURN NEW;
            END;
            $$
        `);

        await queryRunner.query(`
            CREATE TRIGGER chamados_atualizado_em_trigger
            BEFORE UPDATE ON chamados
            FOR EACH ROW
            EXECUTE FUNCTION atualizar_chamados_atualizado_em()
        `);

        await queryRunner.query(`
            CREATE TABLE ia_execucoes (
                id uuid PRIMARY KEY,
                chamado_id uuid REFERENCES chamados(id),
                operacao varchar(50) NOT NULL,
                modelo varchar(100) NOT NULL,
                versao_prompt varchar(50) NOT NULL,
                duracao_ms int NOT NULL,
                tokens_entrada int,
                tokens_saida int,
                validacao_ok boolean NOT NULL,
                categoria_erro varchar(80),
                etapa_falha varchar(80),
                criado_em timestamptz NOT NULL DEFAULT now()
            )
        `);
    }

        public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
        DROP TRIGGER IF EXISTS chamados_atualizado_em_trigger ON chamados;
    `);
    await queryRunner.query(`
        DROP FUNCTION IF EXISTS atualizar_chamados_atualizado_em();
    `);
    await queryRunner.query(`
        DROP TABLE IF EXISTS ia_execucoes;
    `);
    await queryRunner.query(`
        DROP TABLE IF EXISTS chamados;
    `);
    }
}
