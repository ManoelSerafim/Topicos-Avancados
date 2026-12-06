import { Component, computed, input } from '@angular/core';
import { PrioridadeProposta } from '../../core/models/chamados.contracts';

const ROTULOS_PRIORIDADE: Record<PrioridadeProposta, string> = {
  CRITICA: 'Crítica',
  ALTA: 'Alta',
  MEDIA: 'Média',
  BAIXA: 'Baixa',
  REVISAO_HUMANA: 'Revisão humana',
};

const CLASSES_DOT: Record<PrioridadeProposta, string> = {
  CRITICA: 'dot-critica',
  ALTA: 'dot-alta',
  MEDIA: 'dot-media',
  BAIXA: 'dot-baixa',
  REVISAO_HUMANA: 'dot-revisao',
};

@Component({
  selector: 'app-prioridade-dot',
  standalone: true,
  template: `
    <span class="prio-inline" [style.font-size]="grande() ? '20px' : '13px'" [style.font-weight]="grande() ? '600' : '500'">
      <span class="dot" [class.dot-lg]="grande()" [class]="dotClass()"></span>
      <span>{{ rotulo() }}</span>
    </span>
  `,
})
export class PrioridadeDotComponent {
  readonly prioridade = input.required<PrioridadeProposta>();
  readonly grande = input<boolean>(false);
  readonly compacto = input<boolean>(false);

  protected readonly rotulo = computed(() => {
    const p = this.prioridade();
    if (this.compacto() && p === 'REVISAO_HUMANA') {
      return 'Revisão';
    }
    return ROTULOS_PRIORIDADE[p];
  });

  protected readonly dotClass = computed(() => CLASSES_DOT[this.prioridade()]);
}
