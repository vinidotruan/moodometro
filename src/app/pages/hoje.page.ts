import { ChangeDetectionStrategy, Component, computed, DestroyRef, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ButtonComponent, ChipComponent, Mood, MoodPickerComponent } from '../../lib/ui';
import { AuthService } from '../core/auth/auth.service';
import { DataService } from '../core/data.service';
import { HapticsService } from '../core/haptics.service';
import { ToastService } from '../core/toast.service';

const TOPICS = ['Trabalho', 'Nós dois', 'Família', 'Saúde', 'Prefiro não falar'];
/** Quanto tempo o botão fica dizendo "Compartilhado" antes de virar "Atualizar humor". */
const SHARED_MS = 1600;

/**
 * Texto do botão principal. Diz com quantas pessoas vai compartilhar, porque numa tela pequena
 * ou com muita gente os nomes de "Quem vê" podem ficar atrás dele. Sem ninguém marcado, não promete nada.
 */
export function shareButtonText(viewers: number, alreadyShared: boolean): string {
  if (viewers <= 0) return alreadyShared ? 'Atualizar humor' : 'Compartilhar humor';
  const who = peopleText(viewers);
  return alreadyShared ? `Atualizar para ${who}` : `Compartilhar com ${who}`;
}

function peopleText(n: number): string {
  return n === 1 ? '1 pessoa' : `${n} pessoas`;
}

@Component({
  selector: 'mm-hoje-page',
  imports: [MoodPickerComponent, ChipComponent, ButtonComponent, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="mm-page">
      <header class="head">
        <p class="mm-muted">{{ today }}</p>
        <h1 class="mm-h1">Oi, {{ firstName() }}! Como você tá hoje?</h1>
      </header>

      @if (incoming().length) {
        <a class="req-banner" routerLink="/pessoas">
          <strong>{{ incoming().length === 1 ? 'Você tem 1 pedido de conexão' : 'Você tem ' + incoming().length + ' pedidos de conexão' }}</strong>
          <span>Ver e responder</span>
        </a>
      }

      <mm-mood-picker [moods]="data.moods()" [value]="me().mood" (valueChange)="setMood($event)" />

      <!-- "Quem vê" vem antes do recado: os nomes têm que estar à vista, acima do botão, na hora de compartilhar. -->
      <div class="mm-field viewers">
        <div class="viewers-head">
          <span class="mm-label" id="quem">Quem vê</span>
          @if (people().length) {
            <button type="button" class="toggle-all" (click)="toggleAllViewers()">
              {{ allSelected() ? 'Desmarcar todos' : 'Marcar todos' }}
            </button>
          }
        </div>
        <div class="mm-row" role="group" aria-labelledby="quem">
          @for (p of people(); track p.id) {
            <mm-chip [selected]="me().viewers.includes(p.id)" (selectedChange)="toggleViewer(p.id, $event)">{{ p.name }}</mm-chip>
          }
        </div>
      </div>

      <div class="mm-field">
        <label class="mm-label" for="nota">Hoje eu quero falar sobre…</label>
        <textarea id="nota" class="mm-input" placeholder="Escreve aqui (opcional)"
          [value]="me().note" (input)="data.updateMe({ note: $any($event.target).value })"></textarea>
        <div class="mm-row">
          @for (t of topics; track t) {
            <mm-chip [selected]="me().topics.includes(t)" (selectedChange)="toggleTopic(t, $event)">{{ t }}</mm-chip>
          }
        </div>
      </div>

      <!-- Preso acima das abas: o botão principal aparece sem precisar rolar. -->
      <div class="cta mm-action-bar">
        <mm-button size="lg" [block]="true" [disabled]="!me().mood" [loading]="sharing()" (click)="share()">
          @if (justShared()) {
            <svg class="ok" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>
            Compartilhado
          } @else {
            {{ shareText() }}
          }
        </mm-button>
      </div>
      <!-- Quem usa leitor de tela ouve a confirmação que os outros veem no botão. -->
      <span class="mm-sr-only" role="status">{{ justShared() ? sharedAnnouncement() : '' }}</span>
      @if (sharedLabel(); as s) {
        <p class="mm-muted" style="text-align:center">{{ s }}</p>
      } @else if (!me().mood) {
        <p class="mm-muted" style="text-align:center">Escolhe um humor pra compartilhar</p>
      }
    </div>
  `,
  styles: `
    .req-banner {
      display: flex; flex-direction: column; gap: 2px; padding: var(--mm-space-4);
      border-radius: var(--mm-radius-md); border: var(--mm-border-width) solid var(--mm-primary-strong);
      background: var(--mm-surface-raised); color: var(--mm-text); text-decoration: none; box-shadow: var(--mm-shadow-sm);
    }
    .req-banner span { font-size: var(--mm-text-sm); color: var(--mm-primary-strong); font-weight: var(--mm-weight-label); }
    .head { display: flex; flex-direction: column; gap: var(--mm-space-1); }
    /* O título já tem a altura do botão "Marcar todos"; não precisa de tanto respiro até os nomes. */
    .viewers { gap: var(--mm-space-2); }
    .viewers-head { display: flex; align-items: center; justify-content: space-between; gap: var(--mm-space-3); }
    .toggle-all {
      min-height: var(--mm-touch); padding: 0 var(--mm-space-2); border: 0; border-radius: var(--mm-radius-pill);
      background: transparent; color: var(--mm-primary-strong); font: inherit; font-size: var(--mm-text-sm);
      font-weight: var(--mm-weight-label); cursor: pointer;
    }
    @media (hover: hover) {
      .toggle-all:hover { background: var(--mm-surface-raised); }
    }
    /* O que passa por baixo do botão some num degradê pra cor do fundo, em vez de ser cortado seco. */
    .cta::before {
      content: ''; position: absolute; z-index: -1; pointer-events: none;
      /* Embaixo vai 1 px além do respiro: a barra de abas mede 71 px, e sem isso sobrava uma linha de texto à mostra. */
      inset: calc(-1 * var(--mm-space-5)) calc(-1 * var(--mm-page-pad)) calc(-1 * var(--mm-space-2) - 1px);
      background: linear-gradient(to bottom, transparent, var(--mm-bg) var(--mm-space-5));
    }
    .ok { animation: ok-in 200ms var(--mm-ease); }
    @keyframes ok-in { from { opacity: 0; transform: scale(0.9); } }
  `,
})
export class HojePage {
  protected readonly data = inject(DataService);
  private readonly auth = inject(AuthService);
  private readonly toast = inject(ToastService);
  private readonly haptics = inject(HapticsService);

  protected readonly topics = TOPICS;
  protected readonly me = this.data.me;
  protected readonly people = this.data.connectedPeople;
  protected readonly incoming = this.data.incomingRequests;
  protected readonly firstName = computed(() => this.auth.user()?.name.split(' ')[0] ?? 'você');
  protected readonly allSelected = computed(() => {
    const people = this.people();
    const viewers = this.me().viewers;
    return people.length > 0 && people.every((p) => viewers.includes(p.id));
  });
  protected readonly today = new Intl.DateTimeFormat('pt-BR', { weekday: 'long', day: 'numeric', month: 'short' }).format(new Date());
  protected readonly sharedLabel = computed(() => {
    const at = this.me().sharedAt;
    if (!at) return null;
    const hh = new Intl.DateTimeFormat('pt-BR', { hour: '2-digit', minute: '2-digit' }).format(new Date(at));
    const n = this.viewerCount();
    return n ? `Compartilhado às ${hh} com ${peopleText(n)}` : `Compartilhado às ${hh}`;
  });
  /**
   * Quantas pessoas vão ver: só quem está conectado e marcado. É a mesma conta que o compartilhamento
   * faz na hora de enviar, então o número do botão é o número de verdade.
   */
  protected readonly viewerCount = computed(() => {
    const viewers = this.me().viewers;
    return this.people().filter((p) => viewers.includes(p.id)).length;
  });
  protected readonly shareText = computed(() => shareButtonText(this.viewerCount(), !!this.me().sharedAt));
  protected readonly sharedAnnouncement = computed(() => {
    const n = this.viewerCount();
    return n ? `Humor compartilhado com ${peopleText(n)}` : 'Humor compartilhado';
  });

  protected setMood(m: Mood | null): void {
    this.data.updateMe({ mood: m });
  }

  protected toggleTopic(t: string, on: boolean): void {
    const cur = this.me().topics;
    this.data.updateMe({ topics: on ? [...cur, t] : cur.filter((x) => x !== t) });
  }

  protected toggleViewer(id: string, on: boolean): void {
    const cur = this.me().viewers;
    this.data.updateMe({ viewers: on ? [...cur, id] : cur.filter((x) => x !== id) });
  }

  protected toggleAllViewers(): void {
    const ids = this.people().map((p) => p.id);
    if (!ids.length) return;
    if (this.allSelected()) {
      this.data.updateMe({ viewers: this.me().viewers.filter((id) => !ids.includes(id)) });
    } else {
      this.data.updateMe({ viewers: Array.from(new Set([...this.me().viewers, ...ids])) });
    }
  }

  protected readonly sharing = signal(false);
  /** Logo depois de compartilhar, o botão confirma ali mesmo por um instante. */
  protected readonly justShared = signal(false);
  private sharedTimer?: ReturnType<typeof setTimeout>;

  constructor() {
    inject(DestroyRef).onDestroy(() => clearTimeout(this.sharedTimer));
  }

  protected async share(): Promise<void> {
    if (!this.me().mood || this.sharing()) return;
    if (this.viewerCount() === 0) {
      this.toast.show('Escolhe pelo menos uma pessoa');
      return;
    }
    this.sharing.set(true);
    try {
      await this.data.shareMood();
      this.haptics.success();
      this.justShared.set(true);
      clearTimeout(this.sharedTimer);
      this.sharedTimer = setTimeout(() => this.justShared.set(false), SHARED_MS);
    } catch {
      this.toast.show('Não deu pra compartilhar agora');
    } finally {
      this.sharing.set(false);
    }
  }
}
