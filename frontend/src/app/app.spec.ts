import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { App } from './app';
import { routes } from './app.routes';
import { PerfilSessaoService } from './core/services/perfil-sessao.service';

describe('App', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [App],
      providers: [provideRouter(routes)],
    }).compileComponents();
  });

  it('deve renderizar a marca TriagemIA e navegação principal', async () => {
    const fixture = TestBed.createComponent(App);
    await fixture.whenStable();
    const compiled = fixture.nativeElement as HTMLElement;

    expect(compiled.querySelector('.brand-name')?.textContent).toContain(
      'TriagemIA',
    );
    expect(compiled.textContent).toContain('Nova triagem');
    expect(compiled.textContent).toContain('Fila');
    expect(compiled.textContent).toContain('Operação');
  });

  it('deve alternar perfil entre Solicitante e Atendente', async () => {
    const fixture = TestBed.createComponent(App);
    const sessao = TestBed.inject(PerfilSessaoService);
    await fixture.whenStable();

    expect(sessao.perfil()).toBe('SOLICITANTE');

    const botoes = Array.from(
      (fixture.nativeElement as HTMLElement).querySelectorAll('.role-btn'),
    ) as HTMLButtonElement[];
    const btnAtendente = botoes.find((b) =>
      b.textContent?.includes('Atendente'),
    );
    btnAtendente?.click();
    fixture.detectChanges();

    expect(sessao.perfil()).toBe('ATENDENTE');
  });
});
