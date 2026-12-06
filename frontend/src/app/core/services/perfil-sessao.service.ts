import { Injectable, signal } from '@angular/core';
import { environment } from '../../../environments/environment';
import { PerfilUsuario } from '../models/chamados.contracts';

@Injectable({ providedIn: 'root' })
export class PerfilSessaoService {
  readonly perfil = signal<PerfilUsuario>('SOLICITANTE');
  readonly modoMock = signal<boolean>(environment.useMock);

  definirPerfil(perfil: PerfilUsuario): void {
    this.perfil.set(perfil);
  }

  alternarModoMock(): void {
    this.modoMock.update((atual) => !atual);
  }
}
