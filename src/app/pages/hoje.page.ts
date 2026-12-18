import { ChangeDetectionStrategy, Component, computed, DestroyRef, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ButtonComponent, ChipComponent, Mood, MoodPickerComponent, pending, SkeletonComponent, SkeletonGroupComponent, together } from '../../lib/ui';
import { InstallBalloonComponent } from '../components/install-balloon.component';
import { DataService } from '../core/data.service';
import { HapticsService } from '../core/haptics.service';
import { sendProblem } from '../core/offense';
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

function names(list: readonly string[]): string {
  return list.length < 2 ? list.join('') : `${list.slice(0, -1).join(', ')} e ${list[list.length - 1]}`;
}

/**
 * Linha embaixo do botão depois de postar. `reached`: quem pode receber agora. `waiting`: marcadas que
 * ainda não recebem (versão antiga ou chavinha nova). Não promete que chegou pra quem não chegou.
 */
export function sharedText(hh: string, reached: number, waiting: number): string {
  if (!waiting) return reached ? `Compartilhado às ${hh} com ${peopleText(reached)}` : `Compartilhado às ${hh}`;
  if (!reached) return `Postado às ${hh}. Ainda não chegou pra ninguém`;
  return `Compartilhado às ${hh} com ${peopleText(reached)}. Falta ${waiting === 1 ? '1 pessoa' : `${waiting} pessoas`}`;
}

/** Aviso embaixo de "Quem vê": quem está marcado mas ainda não pode receber. */
export function oldAppNote(n: number): string {
  return n === 1
    ? '1 pessoa ainda usa a versão antiga do app.'
    : `${n} pessoas ainda usam a versão antiga do app.`;
}

/**
 * Depois de postar: pra quem não foi, por quê e o que fazer. `old`: quantas estão na versão antiga
 * (o nome delas não abre). `changed`: nomes de quem está com chavinha nova. Se a conta não fecha
 * (a chave de alguém ainda carregando), cai no texto geral.
 */
export function missedText(missed: readonly string[], old: number, changed: readonly string[]): string {
  if (old + changed.length !== missed.length) return `Ainda não foi pra ${names(missed)}.`;
  const parts: string[] = [];
  // Só a primeira frase (pedido do Ruan): o que fazer fica na página da pessoa.
  if (old === 1) parts.push('Ainda não foi pra 1 pessoa com a versão antiga do app.');
  if (old > 1) parts.push(`Ainda não foi pra ${old} pessoas com a versão antiga do app.`);
  if (changed.length === 1) parts.push(`Não foi pra ${changed[0]}, que está com uma chavinha nova.`);
  if (changed.length > 1) parts.push(`Não foi pra ${names(changed)}, que estão com uma chavinha nova.`);
  return parts.join(' ');
}

@Component({
  selector: 'mm-hoje-page',
  imports: [MoodPickerComponent, ChipComponent, ButtonComponent, RouterLink, SkeletonComponent, SkeletonGroupComponent, InstallBalloonComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="mm-page">
      <header class="head">
        <p class="mm-muted">{{ today }}</p>
        <h1 class="mm-h1">Oi, {{ firstName() }}! Como você tá hoje?</h1>
      </header>

      <mm-install-balloon />

      <!-- Pode nem existir: não guarda lugar. Chegando atrasado, abre o espaço aos poucos. -->
      @if (incoming().length) {
        <div [class.mm-grow-in]="banner.late()">
          <a class="req-banner" routerLink="/pessoas">
            <strong>{{ incoming().length === 1 ? 'Você tem 1 pedido de conexão' : 'Você tem ' + incoming().length + ' pedidos de conexão' }}</strong>
            <span>Ver e responder</span>
          </a>
        </div>
      }

      <mm-mood-picker [moods]="data.moods()" [value]="me().mood" (valueChange)="setMood($event)" />

      <!-- "Quem vê" vem antes do recado: os nomes têm que estar à vista, acima do botão, na hora de compartilhar. -->
      <div class="mm-field viewers" [attr.aria-busy]="peopleState.waiting() ? true : null">
        <div class="viewers-head">
          <span class="mm-label" id="quem">Quem vê</span>
          @if (peopleState.waiting()) {
            <span class="toggle-all wait"><mm-skeleton width="6.5em" /></span>
          } @else if (people().length) {
            <button type="button" class="toggle-all" [class.mm-arrive]="peopleState.late()" (click)="toggleAllViewers()">
              {{ allSelected() ? 'Desmarcar todos' : 'Marcar todos' }}
            </button>
          }
        </div>
        <div class="mm-row" role="group" aria-labelledby="quem">
          @if (peopleState.waiting()) {
            <mm-skeleton-group label="Carregando quem vê">
              <mm-skeleton shape="pill" width="76px" height="44px" />
              <mm-skeleton shape="pill" width="98px" height="44px" />
              <mm-skeleton shape="pill" width="66px" height="44px" />
            </mm-skeleton-group>
          } @else {
            @for (p of people(); track p.id) {
              <mm-chip [class.mm-arrive]="peopleState.late()" [waiting]="p.security?.state === 'waiting'" [selected]="me().viewers.includes(p.id)" (selectedChange)="toggleViewer(p.id, $event)">
                @if (p.security?.state === 'waiting') { <span aria-hidden="true">⏳</span> }
                @if (p.ready.name) { {{ p.name }} } @else { <mm-skeleton width="2.5em" /> }
              </mm-chip>
            }
          }
        </div>
        @if (oldCount(); as n) {
          <p class="old-note" role="status"><span aria-hidden="true">⏳ </span>{{ oldNote(n) }}</p>
        }
      </div>

      <div class="mm-field">
        <label class="mm-label" for="nota">Hoje eu quero falar sobre…</label>
        <textarea id="nota" class="mm-input" data-saved placeholder="Escreve aqui (opcional)"
          [value]="me().note" (input)="data.updateMe({ note: $any($event.target).value })"></textarea>
        <div class="mm-row">
          @for (t of topics; track t) {
            <mm-chip [selected]="me().topics.includes(t)" (selectedChange)="toggleTopic(t, $event)">{{ t }}</mm-chip>
          }
        </div>
      </div>

      <!-- Preso acima das abas: o botão principal aparece sem precisar rolar. -->
      <div class="cta mm-action-bar">
        <mm-button size="lg" [block]="true" [disabled]="!me().mood || meState.waiting()" [loading]="sharing()" (click)="share()">
          @if (meState.waiting()) {
            <!-- O botão já está no lugar; o texto depende do que eu já compartilhei e de quem vê. -->
            <mm-skeleton width="10em" />
          } @else if (justShared()) {
            <svg class="ok" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path pathLength="1" d="M5 12.5l4.5 4.5L19 7.5" /></svg>
            Compartilhado
          } @else {
            {{ shareText() }}
          }
        </mm-button>
        @if (justShared()) {
          <!-- Retorno afetivo: três coraçõezinhos sobem do botão e somem. Movimento reduzido: não aparecem. -->
          <span class="love" aria-hidden="true"><i>💜</i><i>💜</i><i>💜</i></span>
        }
      </div>
      <!-- Quem usa leitor de tela ouve a confirmação que os outros veem no botão. -->
      <span class="mm-sr-only" role="status">{{ justShared() ? sharedAnnouncement() : '' }}</span>
      @if (meState.waiting()) {
        <p class="mm-muted" style="text-align:center" aria-hidden="true"><mm-skeleton width="15em" style="margin-inline:auto" /></p>
      } @else if (sharedLabel(); as s) {
        <p class="mm-muted" style="text-align:center" [class.mm-arrive]="meState.late()">{{ s }}</p>
      } @else if (!me().mood) {
        <p class="mm-muted" style="text-align:center" [class.mm-arrive]="meState.late()">Escolhe um humor pra compartilhar</p>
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
    .toggle-all.wait { display: inline-flex; align-items: center; cursor: default; }
    .old-note {
      margin: 0; padding: var(--mm-space-3); border-radius: var(--mm-radius-md);
      background: color-mix(in srgb, var(--mm-surface-raised) 55%, transparent);
      color: var(--mm-text-muted); font-size: var(--mm-text-sm); line-height: 1.4;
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
    /* O ✓ se desenha, da ponta curta para a longa, enquanto o texto troca. Movimento reduzido: aparece inteiro
       (o tracejado de tamanho 1 cobre a linha toda). */
    .ok path { stroke-dasharray: 1; animation: ok-draw 320ms cubic-bezier(0.4, 0, 0.2, 1) 60ms both; }
    @keyframes ok-draw { 0% { stroke-dashoffset: 1; opacity: 0; } 1% { opacity: 1; } 100% { stroke-dashoffset: 0; } }
    .love { position: absolute; inset: 0; pointer-events: none; }
    .love i {
      position: absolute; top: 0; left: 50%; font-style: normal; font-size: 1.1rem; opacity: 0;
      animation: love-up 1100ms cubic-bezier(0.2, 0.7, 0.3, 1) both;
    }
    .love i:nth-child(1) { --x: -46px; animation-delay: 80ms; }
    .love i:nth-child(2) { --x: 0px; animation-delay: 0ms; font-size: 1.35rem; }
    .love i:nth-child(3) { --x: 46px; animation-delay: 160ms; }
    @keyframes love-up {
      0% { opacity: 0; transform: translate(calc(-50% + var(--x) * 0.4), 6px) scale(0.6); }
      25% { opacity: 1; }
      100% { opacity: 0; transform: translate(calc(-50% + var(--x)), -38px) scale(1); }
    }
    @media (prefers-reduced-motion: reduce) { .love { display: none; } }
  `,
})
export class HojePage {
  protected readonly data = inject(DataService);
  private readonly toast = inject(ToastService);
  private readonly haptics = inject(HapticsService);

  protected readonly topics = TOPICS;
  protected readonly me = this.data.me;
  protected readonly people = this.data.connectedPeople;
  protected readonly incoming = this.data.incomingRequests;
  // O que chega depois de a tela já estar aberta entra suave; o que já estava, entra direto.
  protected readonly meState = pending(() => this.data.meReady());
  /** Os nomes chegam logo depois da lista: espera um instante pra as pílulas entrarem já com nome. */
  private readonly peopleShown = together(() => !this.data.loading(), () => this.people().every((p) => p.ready.name));
  protected readonly peopleState = pending(this.peopleShown);
  protected readonly banner = pending(() => this.incoming().length > 0);
  protected readonly firstName = computed(() => this.data.myName().split(' ')[0] || 'você');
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
    const held = this.heldCount();
    return sharedText(hh, this.viewerCount() - held, held);
  });
  /**
   * Quantas pessoas vão ver: só quem está conectado e marcado. É a mesma conta que o compartilhamento
   * faz na hora de enviar, então o número do botão é o número de verdade.
   */
  protected readonly viewerCount = computed(() => {
    const viewers = this.me().viewers;
    return this.people().filter((p) => viewers.includes(p.id)).length;
  });
  /** Marcadas em "Quem vê", mas ainda na versão antiga: o humor fica pra depois. */
  protected readonly oldCount = computed(() => {
    const viewers = this.me().viewers;
    return this.people().filter((p) => viewers.includes(p.id) && p.security?.state === 'waiting').length;
  });
  protected readonly oldNote = oldAppNote;
  /** Marcadas que ainda não recebem: versão antiga ou chavinha nova esperando conferir. */
  protected readonly heldCount = computed(() => {
    const viewers = this.me().viewers;
    return this.people().filter((p) => viewers.includes(p.id) && (p.security?.state === 'waiting' || p.security?.state === 'changed')).length;
  });
  protected readonly shareText = computed(() => shareButtonText(this.viewerCount(), !!this.me().sharedAt));
  protected readonly sharedAnnouncement = computed(() => {
    const held = this.heldCount();
    const n = this.viewerCount() - held;
    if (held && !n) return 'Humor postado. Ainda não chegou pra ninguém';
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
    const viewers = this.me().viewers;
    try {
      const missed = await this.data.shareMood();
      this.haptics.success();
      this.justShared.set(true);
      clearTimeout(this.sharedTimer);
      this.sharedTimer = setTimeout(() => this.justShared.set(false), SHARED_MS);
      // Sem a chave da pessoa (app antigo, ou chave que mudou), o humor não sai: melhor não ir do que ir aberto.
      if (missed.length) {
        const marked = this.people().filter((p) => viewers.includes(p.id));
        const old = marked.filter((p) => p.security?.state === 'waiting').length;
        const changed = marked.filter((p) => p.security?.state === 'changed').map((p) => p.name);
        this.toast.show(missedText(missed, old, changed));
      }
    } catch (e) {
      this.toast.show(sendProblem(e, 'Não deu pra compartilhar agora'));
    } finally {
      this.sharing.set(false);
    }
  }
}
