import { ChangeDetectionStrategy, Component, computed, ElementRef, output, signal, viewChild } from '@angular/core';
import { ButtonComponent } from '../button/button.component';
import { DRAWING_INKS, DRAWING_MAX_CHARS, DRAWING_PAPER, DRAWING_SIDE, DRAWING_STEP, DRAWING_WIDTHS, DrawingStroke, encodeDrawing, strokePath } from './drawing';

type Painted = DrawingStroke & { d: string };

/** Papel pra desenhar com o dedo: 6 tintas, 3 espessuras, desfazer e limpar. Quem manda o desenho é a tela. */
@Component({
  selector: 'mm-drawing-pad',
  imports: [ButtonComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="paper" [style.background]="paper">
      <svg #area viewBox="0 0 1000 1000" role="img" [attr.aria-label]="strokes().length ? 'Seu desenho' : 'Papel em branco. Desenhe com o dedo'"
        (pointerdown)="down($event)" (pointermove)="move($event)" (pointerup)="end($event)" (pointercancel)="end($event)">
        @for (s of strokes(); track s) {
          <path [attr.d]="s.d" [attr.stroke]="inks[s.ink].color" [attr.stroke-width]="widths[s.width].size" />
        }
        @if (live().length) {
          <path [attr.d]="livePath()" [attr.stroke]="inks[ink()].color" [attr.stroke-width]="widths[width()].size" />
        }
      </svg>
      @if (!strokes().length && !live().length) {
        <span class="hint" aria-hidden="true">Desenhe com o dedo</span>
      }
    </div>
    @if (full()) {
      <p class="full" role="status">O papel encheu. Mande este ou desfaça um traço.</p>
    }

    <div class="row" role="group" aria-label="Cor da tinta">
      @for (i of inks; track i.color) {
        <button type="button" class="dot" [class.on]="ink() === $index" [attr.aria-pressed]="ink() === $index" [attr.aria-label]="i.name"
          [attr.data-haptic]="ink() === $index ? null : ''" (click)="ink.set($index)"><i [style.background]="i.color"></i></button>
      }
    </div>
    <div class="row tight" role="group" aria-label="Espessura do traço">
      <span class="label" aria-hidden="true">Traço</span>
      @for (w of widths; track w.size) {
        <button type="button" class="dot width" [class.on]="width() === $index" [attr.aria-pressed]="width() === $index" [attr.aria-label]="'Traço ' + w.name"
          [attr.data-haptic]="width() === $index ? null : ''" (click)="width.set($index)"><i [style.width.px]="5 + $index * 5.5" [style.height.px]="5 + $index * 5.5"></i></button>
      }
    </div>
    <div class="row tight">
      <mm-button variant="secondary" [block]="true" [disabled]="!past().length" (click)="undo()"><svg class="icon" width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 14L4 9l5-5M4 9h10a6 6 0 0 1 0 12h-3" /></svg> Desfazer</mm-button>
      <mm-button variant="secondary" [block]="true" [disabled]="!strokes().length" (click)="clear()">Limpar</mm-button>
    </div>
  `,
  styles: `
    :host { display: flex; flex-direction: column; gap: var(--mm-space-3); }
    .paper {
      position: relative; aspect-ratio: 1; display: grid; place-items: center; overflow: hidden;
      border-radius: var(--mm-radius-md); border: var(--mm-border-width) solid var(--mm-border-strong);
    }
    /* Dedo no papel desenha: não rola a tela, não dá zoom e não seleciona nada. */
    .paper svg {
      position: absolute; inset: 0; width: 100%; height: 100%; cursor: crosshair;
      touch-action: none; user-select: none; -webkit-user-select: none; -webkit-touch-callout: none;
      fill: none; stroke-linecap: round; stroke-linejoin: round;
    }
    .icon { vertical-align: -4px; fill: none; stroke: currentColor; stroke-width: 2.4; stroke-linecap: round; stroke-linejoin: round; }
    /* O papel é sempre claro, então a dica também não segue o tema. */
    .hint { position: relative; pointer-events: none; color: #6c6378; font-weight: 700; }
    .full { margin: 0; font-size: var(--mm-text-sm); font-weight: 700; color: var(--mm-text); }
    .row { display: flex; align-items: center; justify-content: space-between; gap: 2px; }
    .row.tight { gap: var(--mm-space-3); }
    .row mm-button { flex: 1; }
    .label { margin-right: auto; font-size: var(--mm-text-sm); font-weight: 700; color: var(--mm-text-muted); }
    .dot {
      flex: none; width: var(--mm-touch); height: var(--mm-touch); padding: 0; border-radius: 50%; display: grid; place-items: center; cursor: pointer;
      background: none; border: 3px solid transparent;
    }
    .dot i { width: 28px; height: 28px; border-radius: 50%; border: 2px solid ${DRAWING_PAPER}; }
    .width { background: var(--mm-surface); border: var(--mm-border-width) solid var(--mm-border); }
    .width i { background: var(--mm-text); border: 0; }
    .dot.on { border: 3px solid var(--mm-primary-strong); }
  `,
})
export class DrawingPadComponent {
  /** O desenho mudou: o texto dele, ou vazio quando o papel está em branco. */
  readonly changed = output<string>();

  protected readonly paper = DRAWING_PAPER;
  protected readonly inks = DRAWING_INKS;
  protected readonly widths = DRAWING_WIDTHS;
  protected readonly ink = signal(0);
  protected readonly width = signal(1);
  protected readonly strokes = signal<readonly Painted[]>([]);
  /** Como o papel estava antes de cada mudança. Limpar também entra: "Desfazer" traz o desenho de volta. */
  protected readonly past = signal<readonly (readonly Painted[])[]>([]);
  protected readonly full = signal(false);
  /** O traço que o dedo está fazendo agora. */
  protected readonly live = signal<readonly number[]>([]);
  protected readonly livePath = computed(() => strokePath(this.live()));

  private readonly area = viewChild.required<ElementRef<SVGSVGElement>>('area');
  /** Um dedo por vez: a palma encostada no papel não risca. */
  private finger: number | null = null;
  private box = { left: 0, top: 0, width: 1, height: 1 };

  protected down(e: PointerEvent): void {
    if (this.finger !== null || (e.pointerType === 'mouse' && e.button !== 0)) return;
    this.finger = e.pointerId;
    this.box = this.area().nativeElement.getBoundingClientRect();
    // Sair da borda do papel não larga o traço.
    this.area().nativeElement.setPointerCapture?.(e.pointerId);
    this.live.set(this.at(e));
  }

  protected move(e: PointerEvent): void {
    if (e.pointerId !== this.finger) return;
    // O navegador junta vários pontos num aviso só; sem eles a curva rápida sai quadrada.
    const all = e.getCoalescedEvents?.() ?? [];
    const points = [...this.live()];
    for (const p of all.length ? all : [e]) {
      const [x, y] = this.at(p);
      if (Math.hypot(x - points.at(-2)!, y - points.at(-1)!) >= DRAWING_STEP) points.push(x, y);
    }
    if (points.length !== this.live().length) this.live.set(points);
  }

  protected end(e: PointerEvent): void {
    if (e.pointerId !== this.finger) return;
    this.finger = null;
    const points = this.live();
    this.live.set([]);
    const next = [...this.strokes(), { ink: this.ink(), width: this.width(), points, d: strokePath(points) }];
    // Passou do tamanho que cabe no recado: este traço não entra, e o resto do desenho continua.
    if (encodeDrawing(next).length > DRAWING_MAX_CHARS) this.full.set(true);
    else this.change(next);
  }

  protected undo(): void {
    const past = this.past();
    if (!past.length) return;
    this.past.set(past.slice(0, -1));
    this.show(past.at(-1)!);
  }

  protected clear(): void {
    if (this.strokes().length) this.change([]);
  }

  private change(next: readonly Painted[]): void {
    this.past.update((p) => [...p, this.strokes()]);
    this.show(next);
  }

  private show(strokes: readonly Painted[]): void {
    this.full.set(false);
    this.strokes.set(strokes);
    this.changed.emit(encodeDrawing(strokes));
  }

  private at(e: PointerEvent): [number, number] {
    const on = (n: number, start: number, size: number) => Math.round(Math.max(0, Math.min(1, (n - start) / size)) * DRAWING_SIDE);
    return [on(e.clientX, this.box.left, this.box.width), on(e.clientY, this.box.top, this.box.height)];
  }
}
