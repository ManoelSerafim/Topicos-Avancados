import { Routes } from '@angular/router';

export const routes: Routes = [
  {
    path: '',
    pathMatch: 'full',
    redirectTo: 'chamados/novo',
  },
  {
    path: 'chamados/novo',
    loadComponent: () =>
      import('./chamados/pages/nova-triagem.component').then(
        (m) => m.NovaTriagemComponent,
      ),
  },
  {
    path: 'chamados',
    loadComponent: () =>
      import('./chamados/pages/fila-chamados.component').then(
        (m) => m.FilaChamadosComponent,
      ),
  },
  {
    path: 'chamados/:id',
    loadComponent: () =>
      import('./chamados/pages/revisao-chamado.component').then(
        (m) => m.RevisaoChamadoComponent,
      ),
  },
  {
    path: 'operacao',
    loadComponent: () =>
      import('./operacao/pages/operacao-painel.component').then(
        (m) => m.OperacaoPainelComponent,
      ),
  },
  {
    path: 'ia/chat',
    loadComponent: () =>
      import('./ia/chat-stream.component').then((m) => m.ChatStreamComponent),
  },
  {
    path: '**',
    redirectTo: 'chamados/novo',
  },
];
