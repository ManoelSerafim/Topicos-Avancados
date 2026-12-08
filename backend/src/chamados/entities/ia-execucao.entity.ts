import {
  Entity,
  PrimaryColumn,
  Column,
  CreateDateColumn,
} from 'typeorm';

@Entity({ name: 'ia_execucoes' })
export class IaExecucaoEntity {
  @PrimaryColumn('uuid')
  id!: string;

  @Column({ type: 'uuid', name: 'chamado_id', nullable: true })
  chamadoId?: string | null;

  @Column({ type: 'varchar', length: 50 })
  operacao!: string;

  @Column({ type: 'varchar', length: 100 })
  modelo!: string;

  @Column({ type: 'varchar', length: 50, name: 'versao_prompt' })
  versaoPrompt!: string;

  @Column({ type: 'int', name: 'duracao_ms' })
  duracaoMs!: number;

  @Column({ type: 'int', name: 'tokens_entrada', nullable: true })
  tokensEntrada?: number | null;

  @Column({ type: 'int', name: 'tokens_saida', nullable: true })
  tokensSaida?: number | null;

  @Column({ type: 'boolean', name: 'validacao_ok' })
  validacaoOk!: boolean;

  @Column({ type: 'varchar', length: 80, name: 'categoria_erro', nullable: true })
  categoriaErro?: string | null;

  @Column({ type: 'varchar', length: 80, name: 'etapa_falha', nullable: true })
  etapaFalha?: string | null;

  @CreateDateColumn({
    type: 'timestamptz',
    name: 'criado_em',
    default: () => 'now()',
  })
  criadoEm!: Date;
}