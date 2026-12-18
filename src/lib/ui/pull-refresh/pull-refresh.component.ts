import { ChangeDetectionStrategy, Component, computed, DestroyRef, effect, inject, input, output, signal } from '@angular/core';
import { DOCUMENT } from '@angular/common';

/** Quanto puxar (já com a resistência) para soltar e recarregar. É também onde o ponteiro chega no "alegre". */
export const PULL_TRIGGER = 80;
/** Onde o medidor fica parado enquanto recarrega. */
const PULL_HOLD = 92;
/** Mais que isso o medidor não desce, por mais que o dedo desça. */
const PULL_MAX = 140;
/** Quanto esperar a resposta antes de desistir e avisar com calma. */
export const PULL_TIMEOUT_MS = 8000;
/** Depois de chegar, o ponteiro para no "alegre" por este tempo antes de o medidor sair. */
const SETTLE_MS = 320;
/** Saída mais curta que a entrada (docs/design.md, Movimento). */
const LEAVE_MS = 180;

/**
 * Onde o toque nunca vira "puxar": desenho, barrinhas, campos de texto e o que o próprio componente
 * pedir com `data-no-pull`. Quem rola para o lado (novidades) sai sozinho: o gesto só conta se começar
 * mais para baixo do que para o lado.
 */
const NO_PULL = '.paper, input, textarea, select, [contenteditable], [role="slider"], mm-want-slider, mm-drawing-pad, [data-no-pull]';

/** Os seis humores na ordem do medidor da abertura (src/index.html), da esquerda para a direita. */
const DIAL = [
  { mood: 'choroso', emoji: '😢', angle: -62.5 },
  { mood: 'cansado', emoji: '😴', angle: -37.5 },
  { mood: 'irritado', emoji: '😠', angle: -12.5 },
  { mood: 'alegre', emoji: '😊', angle: 12.5 },
  { mood: 'carente', emoji: '🥺', angle: 37.5 },
  { mood: 'animado', emoji: '🤩', angle: 62.5 },
] as const;
const START_ANGLE = DIAL[0].angle;
const HAPPY_ANGLE = DIAL[3].angle;

type PullState = 'idle' | 'pull' | 'refreshing' | 'done' | 'leaving';

/** Resistência: no começo segue o dedo pela metade; passou do ponto, fica cada vez mais duro. */
export function resist(dy: number): number {
  const d = Math.max(0, dy) * 0.55;
  const past = d <= PULL_TRIGGER ? d : PULL_TRIGGER + (d - PULL_TRIGGER) * 0.35;
  return Math.min(PULL_MAX, past);
}

/** Ângulo do ponteiro para quanto já puxou: sai do "choroso" e chega no "alegre" no ponto de soltar. */
export function pullAngle(dist: number): number {
  const p = Math.min(1, dist / PULL_TRIGGER);
  return START_ANGLE + (HAPPY_ANGLE - START_ANGLE) * p;
}

/** A carinha mais perto do ponteiro acende, como na abertura. */
export function litIndex(angle: number): number {
  let best = 0;
  DIAL.forEach((d, i) => { if (Math.abs(d.angle - angle) < Math.abs(DIAL[best].angle - angle)) best = i; });
  return best;
}

/** Recarrega com prazo: passou de `ms` sem resposta, conta como falha. */
export function withTimeout(task: Promise<void>, ms: number): Promise<void> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('timeout')), ms);
    task.then(
      () => { clearTimeout(timer); resolve(); },
      (e) => { clearTimeout(timer); reject(e); },
    );
  });
}

/**
 * Puxar para recarregar, com o medidor da abertura como indicador.
 *
 * - Só arma com a página no topo e o toque fora de desenho, barrinha e campo (ver NO_PULL).
 * - Puxando, o ponteiro anda do "choroso" ao "alegre" e a carinha embaixo dele acende. No "alegre", soltar recarrega.
 * - Recarregando, o ponteiro varre as carinhas. Chegou: para no "alegre" e o medidor sai. Falhou ou passou
 *   de 8 s: sai e o `failed` avisa quem usa (o shell mostra o aviso).
 * - Enquanto está ligado, o "puxar" do próprio navegador (Chrome no Android) fica desligado.
 * - Movimento reduzido: o medidor aparece parado no "alegre", sem girar nem deslizar.
 */
@Component({
  selector: 'mm-pull-refresh',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    'aria-hidden': 'true',
    '[class]': 'state()',
    '[class.ready]': 'ready()',
    '[style.--mm-pull]': 'shown()',
    '[style.--mm-pull-angle]': 'angle() + "deg"',
  },
  template: `
    <div class="card">
      <div class="dial">
        @for (d of dial; track d.mood; let i = $index) {
          <i [class.on]="lit() === i" [style.--a]="d.angle + 'deg'" [style.--c]="'var(--mm-mood-' + d.mood + ')'"><b>{{ d.emoji }}</b></i>
        }
        <svg width="128" height="128" viewBox="0 0 128 128">
          <path class="n" d="M64-11l5 8H59z" />
          <circle cx="64" cy="64" r="64" />
          <g><circle cx="40.8" cy="49.5" r="7.1" /><circle cx="87.2" cy="49.5" r="7.1" /></g>
          <path class="s" d="M38.2 78.9a29.9 29.9 0 0 0 51.6 0" />
        </svg>
      </div>
    </div>
  `,
  styles: `
    /* O cartão desce de cima, por cima da tela; a tela não se mexe (a barra de Salvar presa embaixo não pula). */
    :host {
      position: fixed; left: 50%; top: env(safe-area-inset-top); z-index: 9; pointer-events: none;
      translate: -50% calc(var(--mm-pull, 0) * 1px - 100%);
      transition: translate 200ms var(--mm-ease), opacity ${LEAVE_MS}ms var(--mm-ease);
      visibility: hidden;
    }
    :host(:not(.idle)) { visibility: visible; }
    :host(.pull) { transition: none; }
    .card {
      position: relative; width: 104px; height: 84px; box-sizing: border-box;
      border-radius: 28px; background: var(--mm-surface); box-shadow: var(--mm-shadow-md);
      border: var(--mm-border-width, 1px) solid var(--mm-card-border);
      transition: scale ${LEAVE_MS}ms var(--mm-ease);
    }
    :host(.leaving) { opacity: 0; }
    :host(.leaving) .card { scale: 0.9; }

    /*
      O medidor da abertura (src/index.html) em 0,4 do tamanho, com as cores do tema. Desenhado em 128px como lá
      e reduzido em volta do centro do rosto: o que se vê (bolinhas + rosto) fica com 88 × 74px, no meio do cartão.
    */
    .dial { position: absolute; left: -13px; top: -12px; width: 128px; height: 128px; scale: 0.4; transform-origin: 64px 64px; }
    svg { position: relative; z-index: 1; display: block; overflow: visible; rotate: var(--mm-pull-angle); }
    svg circle { fill: var(--mm-primary); }
    svg g circle { fill: var(--mm-on-primary); }
    .n { fill: var(--mm-text); stroke: var(--mm-text); stroke-width: 3; stroke-linejoin: round; }
    .s { fill: none; stroke: var(--mm-on-primary); stroke-width: 7; }
    i { position: absolute; left: 45px; top: 45px; width: 38px; height: 38px; rotate: var(--a); }
    b {
      display: grid; place-items: center; width: 100%; height: 100%; border-radius: 50%; background: var(--c);
      font: 400 21px/1 "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif;
      opacity: 0.55; transform: translateY(-102px) rotate(calc(var(--a) * -1));
      transition: opacity 120ms var(--mm-ease), scale 160ms var(--mm-ease);
    }
    .on b { opacity: 1; }
    /* No ponto de soltar, o "alegre" cresce um pouco: dá pra saber sem olhar o número. */
    :host(.ready) .on b, :host(.done) .on b { scale: 1.15; }

    /* Recarregando: o ponteiro varre do "choroso" ao "animado" e volta, sem parar. */
    :host(.refreshing) svg { animation: mm-pull-sweep 900ms ease-in-out infinite alternate; }
    :host(.refreshing) i b { opacity: 0.55; scale: 1; }
    :host(.done) svg { transition: rotate 240ms var(--mm-ease); }
    @keyframes mm-pull-sweep { from { rotate: -62.5deg; } to { rotate: 62.5deg; } }

    /* Movimento reduzido: aparece e some no lugar, parado no "alegre". */
    @media (prefers-reduced-motion: reduce) {
      :host { translate: -50% 12px; opacity: 0; transition: none !important; }
      :host(.pull) { opacity: min(1, calc(var(--mm-pull, 0) / ${PULL_TRIGGER})); }
      :host(.refreshing), :host(.done) { opacity: 1; }
      :host(.leaving) { opacity: 0; }
      svg { rotate: ${HAPPY_ANGLE}deg !important; animation: none !important; transition: none !important; }
      .card, b { transition: none !important; }
      :host(.leaving) .card { scale: none; }
    }
  `,
})
export class PullRefreshComponent {
  /** Liga o gesto. Desligado, a tela se comporta como sempre (e o "puxar" do navegador volta). */
  readonly enabled = input(true);
  /** O que recarregar. Resolve quando os dados chegaram; rejeita se falhar. */
  readonly action = input.required<() => Promise<void>>();
  readonly timeoutMs = input(PULL_TIMEOUT_MS);
  /** Não deu (erro ou passou do prazo). Quem usa mostra um aviso calmo. */
  readonly failed = output<void>();
  /** Chegou. */
  readonly refreshed = output<void>();

  protected readonly dial = DIAL;
  protected readonly state = signal<PullState>('idle');
  private readonly dist = signal(0);

  /** Até onde o cartão desce: segue o dedo puxando e fica parado recarregando. */
  protected readonly shown = computed(() => {
    const s = this.state();
    if (s === 'pull') return this.dist();
    return s === 'refreshing' || s === 'done' || s === 'leaving' ? PULL_HOLD : 0;
  });
  protected readonly ready = computed(() => this.state() === 'pull' && this.dist() >= PULL_TRIGGER);
  protected readonly angle = computed(() => (this.state() === 'pull' ? pullAngle(this.dist()) : HAPPY_ANGLE));
  protected readonly lit = computed(() => (this.state() === 'refreshing' ? -1 : litIndex(this.angle())));

  private readonly doc = inject(DOCUMENT);
  private start: { x: number; y: number } | null = null;
  private decided = false;
  private timers: ReturnType<typeof setTimeout>[] = [];

  constructor() {
    const onStart = (e: TouchEvent) => this.onStart(e);
    const onMove = (e: TouchEvent) => this.onMove(e);
    const onEnd = () => this.onEnd();
    this.doc.addEventListener('touchstart', onStart, { passive: true });
    // Não passivo: só assim dá pra segurar a rolagem (e o "esticar" do iPhone) enquanto puxa.
    this.doc.addEventListener('touchmove', onMove, { passive: false });
    this.doc.addEventListener('touchend', onEnd, { passive: true });
    this.doc.addEventListener('touchcancel', onEnd, { passive: true });

    // O Chrome do Android tem o próprio "puxar para recarregar" (recarrega a página toda): fica desligado aqui.
    const root = this.doc.documentElement;
    effect(() => { root.style.overscrollBehaviorY = this.enabled() ? 'contain' : ''; });

    inject(DestroyRef).onDestroy(() => {
      this.doc.removeEventListener('touchstart', onStart);
      this.doc.removeEventListener('touchmove', onMove);
      this.doc.removeEventListener('touchend', onEnd);
      this.doc.removeEventListener('touchcancel', onEnd);
      root.style.overscrollBehaviorY = '';
      this.timers.forEach(clearTimeout);
    });
  }

  private onStart(e: TouchEvent): void {
    this.start = null;
    if (!this.enabled() || this.state() !== 'idle' || e.touches.length !== 1) return;
    if ((this.doc.defaultView?.scrollY ?? 0) > 0) return;
    const target = e.target instanceof Element ? e.target : null;
    if (target?.closest(NO_PULL)) return;
    if (this.doc.querySelector('dialog[open], [aria-modal="true"]')) return;
    if (target && insideScrolledBox(target)) return;
    const t = e.touches[0];
    this.start = { x: t.clientX, y: t.clientY };
    this.decided = false;
  }

  private onMove(e: TouchEvent): void {
    if (!this.start) return;
    if (e.touches.length !== 1) return this.release();
    const t = e.touches[0];
    const dx = t.clientX - this.start.x;
    const dy = t.clientY - this.start.y;
    if (!this.decided) {
      if (Math.hypot(dx, dy) < 6) return;
      // Mais para o lado (novidades, carrossel) ou para cima (rolar a página): não é comigo.
      if (Math.abs(dx) > Math.abs(dy) || dy < 0) { this.start = null; return; }
      this.decided = true;
    }
    if (e.cancelable) e.preventDefault();
    this.dist.set(resist(dy));
    this.state.set('pull');
  }

  private onEnd(): void {
    if (!this.start) return;
    this.start = null;
    if (this.state() !== 'pull') return;
    if (this.dist() >= PULL_TRIGGER) this.refresh();
    else this.release();
  }

  /** Soltou antes do ponto: o cartão volta para cima e nada acontece. */
  private release(): void {
    this.start = null;
    if (this.state() === 'pull') this.state.set('idle');
    this.dist.set(0);
  }

  private refresh(): void {
    this.state.set('refreshing');
    let task: Promise<void>;
    try {
      task = Promise.resolve(this.action()());
    } catch (e) {
      task = Promise.reject(e);
    }
    withTimeout(task, this.timeoutMs()).then(
      () => {
        this.state.set('done');
        this.refreshed.emit();
        this.later(SETTLE_MS, () => this.leave());
      },
      () => {
        this.failed.emit();
        this.leave();
      },
    );
  }

  private leave(): void {
    this.state.set('leaving');
    this.later(LEAVE_MS, () => {
      this.state.set('idle');
      this.dist.set(0);
    });
  }

  private later(ms: number, fn: () => void): void {
    this.timers.push(setTimeout(fn, ms));
  }
}

/** O toque começou dentro de uma caixa que rola sozinha e não está no topo: puxar ali é rolar a caixa. */
function insideScrolledBox(el: Element): boolean {
  for (let n: Element | null = el; n && n !== document.documentElement; n = n.parentElement) {
    if (n.scrollTop > 0) return true;
  }
  return false;
}
