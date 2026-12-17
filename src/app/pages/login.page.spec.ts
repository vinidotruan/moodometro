import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { AuthService } from '../core/auth/auth.service';
import { APP_CONFIG } from '../core/config';
import { ThemeService } from '../core/theme.service';
import { LoginPage } from './login.page';

const FRASE = 'Pra criar a conta, marque que você tem 18 anos ou mais.';

describe('LoginPage: trava dos 18 anos', () => {
  const auth = { isDemo: false, signUp: vi.fn(), signIn: vi.fn() };
  let el: HTMLElement;
  let fixture: ReturnType<typeof TestBed.createComponent<LoginPage>>;

  const q = <T extends HTMLElement>(s: string) => el.querySelector(s) as T | null;
  const modo = async (i: number) => {
    el.querySelectorAll<HTMLButtonElement>('.seg button')[i].click();
    fixture.detectChanges();
    await fixture.whenStable();
  };
  const preencher = () => {
    q<HTMLInputElement>('[name=username]')!.value = 'ana';
    q<HTMLInputElement>('[name=name]')!.value = 'Ana';
    q<HTMLInputElement>('[name=password]')!.value = 'segredo123';
  };
  const enviar = async () => {
    q<HTMLButtonElement>('button[type=submit]')!.click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  };

  beforeEach(async () => {
    auth.signUp.mockReset().mockResolvedValue({});
    auth.signIn.mockReset().mockResolvedValue({});
    TestBed.configureTestingModule({
      providers: [
        { provide: AuthService, useValue: auth },
        { provide: ThemeService, useValue: { toggle: () => {}, label: () => 'Claro' } },
        { provide: Router, useValue: { url: '/', parseUrl: () => ({ queryParams: {} }), navigateByUrl: vi.fn().mockResolvedValue(true) } },
      ],
    });
    fixture = TestBed.createComponent(LoginPage);
    el = fixture.nativeElement;
    fixture.detectChanges();
    await modo(1);
  });

  it('só aparece em Criar conta e começa desmarcada', async () => {
    expect(q<HTMLInputElement>('[name=maior]')!.checked).toBe(false);
    await modo(0);
    expect(q('[name=maior]')).toBeNull();
  });

  it('sem marcar, não cria a conta e mostra a frase ligada à caixa', async () => {
    preencher();
    await enviar();
    const box = q<HTMLInputElement>('[name=maior]')!;
    expect(auth.signUp).not.toHaveBeenCalled();
    expect(q('[role=alert]')!.textContent!.trim()).toBe(FRASE);
    expect(box.getAttribute('aria-invalid')).toBe('true');
    expect(box.getAttribute('aria-describedby')).toBe(q('[role=alert]')!.id);
    expect(document.activeElement).toBe(box);
  });

  it('marcar limpa a frase e permite criar', async () => {
    preencher();
    await enviar();
    q<HTMLInputElement>('[name=maior]')!.click();
    fixture.detectChanges();
    expect(q('[role=alert]')!.textContent!.trim()).toBe('');
    expect(q('[name=maior]')!.getAttribute('aria-invalid')).toBeNull();
    await enviar();
    expect(auth.signUp).toHaveBeenCalledWith('ana', 'Ana', 'segredo123');
  });

  it('entrar não depende da caixa', async () => {
    await modo(0);
    q<HTMLInputElement>('[name=username]')!.value = 'ana';
    q<HTMLInputElement>('[name=password]')!.value = 'segredo123';
    await enviar();
    expect(auth.signIn).toHaveBeenCalledWith('ana', 'segredo123');
  });

  it('conta demo não depende da caixa', async () => {
    const demo = APP_CONFIG.demoAccounts?.[0];
    if (!demo) return;
    el.querySelector<HTMLButtonElement>('.quick')!.click();
    await fixture.whenStable();
    expect(auth.signIn).toHaveBeenCalledWith(demo.username, demo.password);
    expect(auth.signUp).not.toHaveBeenCalled();
  });

  it('trocar de modo desmarca a caixa e some a frase', async () => {
    q<HTMLInputElement>('[name=maior]')!.click();
    await modo(0);
    await modo(1);
    expect(q<HTMLInputElement>('[name=maior]')!.checked).toBe(false);
    preencher();
    await enviar();
    expect(q('[role=alert]')!.textContent!.trim()).toBe(FRASE);
    await modo(0);
    expect(q('[role=alert]')!.textContent!.trim()).toBe('');
  });
});
