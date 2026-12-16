import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterOutlet } from '@angular/router';
import { filter, map } from 'rxjs';
import { Tab, TabBarComponent } from '../../lib/ui';
import { DataService } from '../core/data.service';
import { ToastService } from '../core/toast.service';

@Component({
  selector: 'mm-shell',
  imports: [RouterOutlet, TabBarComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="app" [class.typing]="typing()" (focusin)="onFocus()" (focusout)="onBlur()">
      <main class="content"><router-outlet /></main>
      <div class="toast" role="status" aria-live="polite">
        @if (toast.message(); as m) { <span class="pill">{{ m }}</span> }
      </div>
      <mm-tab-bar class="tabs" [tabs]="tabs()" [active]="active()" (activeChange)="go($event)" (reselect)="backToTop($event)" />
    </div>
  `,
  styles: `
    .app { max-width: 480px; margin: 0 auto; min-height: var(--mm-screen-h); display: flex; flex-direction: column; position: relative; --mm-tabs-h: calc(72px + env(safe-area-inset-bottom)); }
    .app.typing { --mm-tabs-h: 0px; }
    .content { flex: 1; }
    .tabs { position: sticky; bottom: 0; padding-bottom: env(safe-area-inset-bottom); background: var(--mm-surface); }
    /* Com o teclado aberto (campo de texto focado), a barra subiria junto: fica escondida enquanto digita. */
    .app.typing .tabs { display: none; }
    .toast {
      position: fixed; left: 50%; transform: translateX(-50%); z-index: 10;
      bottom: calc(80px + env(safe-area-inset-bottom)); pointer-events: none;
    }
    .pill {
      display: block; padding: var(--mm-space-3) var(--mm-space-4); border-radius: var(--mm-radius-pill);
      background: var(--mm-text); color: var(--mm-bg); font-size: var(--mm-text-sm); font-weight: 700; white-space: nowrap;
      box-shadow: 0 8px 24px rgba(0, 0, 0, 0.16); animation: pop 200ms var(--mm-ease);
    }
    @keyframes pop { from { opacity: 0; transform: translateY(8px); } }
  `,
})
export class ShellPage {
  protected readonly toast = inject(ToastService);
  private readonly router = inject(Router);
  private readonly data = inject(DataService);

  /** Pessoas ganha um contador enquanto tem pedido de conexão esperando resposta. */
  protected readonly tabs = computed<Tab[]>(() => {
    const requests = this.data.incomingRequests().length;
    return [
      { id: 'hoje', label: 'Hoje', icon: 'humor' },
      {
        id: 'pessoas', label: 'Pessoas', icon: 'pessoas',
        badge: requests, badgeLabel: requests === 1 ? '1 pedido recebido' : `${requests} pedidos recebidos`,
      },
      { id: 'convidar', label: 'Adicionar', icon: 'adicionar' },
      { id: 'perfil', label: 'Perfil', icon: 'perfil' },
    ];
  });

  protected readonly active = toSignal(
    this.router.events.pipe(
      filter((e) => e instanceof NavigationEnd),
      map(() => this.section()),
    ),
    { initialValue: this.section() },
  );

  /** Tem campo de texto focado (teclado aberto no celular). */
  protected readonly typing = signal(false);
  private blurTimer?: ReturnType<typeof setTimeout>;

  protected onFocus(): void {
    clearTimeout(this.blurTimer);
    this.typing.set(isTextField(document.activeElement));
  }

  /**
   * A barra só volta um pouco depois do campo perder o foco: se voltasse na hora,
   * o layout mudaria no meio do toque e o botão tocado (ex.: "Adicionar") perderia o clique.
   */
  protected onBlur(): void {
    clearTimeout(this.blurTimer);
    this.blurTimer = setTimeout(() => this.typing.set(isTextField(document.activeElement)), 300);
  }

  protected go(id: string): void {
    this.router.navigate(['/', id]);
  }

  /** Tocar na aba aberta volta pro começo dela: da página de alguém pra lista, ou pro topo da tela. */
  protected async backToTop(id: string): Promise<void> {
    await this.router.navigate(['/', id]);
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    window.scrollTo({ top: 0, behavior: still ? 'auto' : 'smooth' });
  }

  private section(): string {
    return this.router.url.split('/')[1]?.split('?')[0] || 'hoje';
  }
}

const NOT_TEXT = new Set(['range', 'checkbox', 'radio', 'button', 'submit', 'reset', 'file', 'color']);
function isTextField(el: Element | null): boolean {
  if (el instanceof HTMLTextAreaElement) return true;
  return el instanceof HTMLInputElement && !NOT_TEXT.has(el.type);
}
