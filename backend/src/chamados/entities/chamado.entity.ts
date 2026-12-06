import {
  Column,
  CreateDateColumn,
  Entity,
  PrimaryColumn,
  UpdateDateColumn,
} from 'typeorm';

import { FonteRagDto } from '../../types/types';
import { type ChamadoStatusFluxo } from '../../types/types';
import { type OrigemAlteracao } from '../../types/types';
import { type PrioridadeProposta } from '../../types/types';
import { type ChamadoPrioridade } from '../../types/types';

@Entity({ name: 'chamados' })
export class ChamadoEntity {
  @PrimaryColumn('uuid')
  id!: string;

  @Column({ type: 'text', name: 'texto_original' })
  textoOriginal!: string;

  @Column({ type: 'varchar', length: 255, name: 'anexo_nome', nullable: true })
  anexoNome?: string | null;

  @Column({ type: 'varchar', length: 100, name: 'anexo_tipo', nullable: true })
  anexoTipo?: string | null;

  @Column({ type: 'varchar', length: 30, name: 'prioridade_proposta' })
  prioridadeProposta!: PrioridadeProposta;

  @Column({ type: 'text', name: 'justificativa_proposta' })
  justificativaProposta!: string;

  @Column({ type: 'boolean', name: 'revisao_humana_obrigatoria' })
  revisaoHumanaObrigatoria!: boolean;

  @Column({
    type: 'varchar',
    length: 30,
    name: 'prioridade_confirmada',
    nullable: true,
  })
  prioridadeConfirmada?: ChamadoPrioridade | null;

  @Column({ type: 'text', name: 'justificativa_confirmada', nullable: true })
  justificativaConfirmada?: string | null;

  @Column({
    type: 'varchar',
    length: 30,
    name: 'status_fluxo',
    default: 'AGUARDANDO_REVISAO',
  })
  statusFluxo!: ChamadoStatusFluxo;

  @Column({
    type: 'varchar',
    length: 30,
    name: 'origem_ultima_alteracao',
    default: 'IA',
  })
  origemUltimaAlteracao!: OrigemAlteracao;

  @Column({ type: 'varchar', length: 120, name: 'revisado_por', nullable: true })
  revisadoPor?: string | null;

  @Column({ type: 'text', name: 'observacao_revisao', nullable: true })
  observacaoRevisao?: string | null;

  @Column({ type: 'boolean', name: 'divergencia_ia', default: false })
  divergenciaIa!: boolean;

  @Column({ type: 'jsonb', name: 'fontes_rag', nullable: true })
  fontesRag?: FonteRagDto[] | null;

  @Column({ type: 'varchar', length: 100, name: 'modelo_utilizado' })
  modeloUtilizado!: string;

  @Column({ type: 'varchar', length: 50, name: 'versao_prompt' })
  versaoPrompt!: string;

  @CreateDateColumn({
    type: 'timestamptz',
    name: 'criado_em',
    default: () => 'now()',
  })
  criadoEm!: Date;

  @UpdateDateColumn({
    type: 'timestamptz',
    name: 'atualizado_em',
    default: () => 'now()',
  })
  atualizadoEm!: Date;

  @Column({ type: 'timestamptz', name: 'revisado_em', nullable: true })
  revisadoEm?: Date | null;
}