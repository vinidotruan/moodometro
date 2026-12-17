import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { DRAWING_INKS, DRAWING_PAPER, DRAWING_WIDTHS, parseDrawing, shakyPaths, strokePath } from './drawing';
import { shakyFrame } from './shaky-frame';

/** Mostra um desenho pronto no papel dele, sempre claro. Ocupa a largura que tiver. */
@Component({
  selector: 'mm-drawing',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '[style.background]': 'paper' },
  template: `
    <svg viewBox="0 0 1000 1000" role="img" [attr.aria-label]="label()">
      @for (s of strokes(); track $index) {
        <path [attr.d]="s.d[s.d.length > 1 ? frame() : 0]" [attr.stroke]="s.color" [attr.stroke-width]="s.size" />
      }
    </svg>
  `,
  styles: `
    :host { display: block; aspect-ratio: 1; border-radius: var(--mm-radius-sm); border: var(--mm-border-width) solid var(--mm-border); overflow: hidden; }
    svg { display: block; width: 100%; height: 100%; fill: none; stroke-linecap: round; stroke-linejoin: round; }
  `,
})
export class DrawingComponent {
  readonly value = input.required<string>();
  readonly label = input('Desenho');
  protected readonly paper = DRAWING_PAPER;
  /** `d` tem uma linha no traço normal e as versões que se alternam no tremidinho. */
  protected readonly strokes = computed(() =>
    (parseDrawing(this.value()) ?? []).map((s) => {
      const size = DRAWING_WIDTHS[s.width].size;
      return { d: s.shaky ? shakyPaths(s.points, size) : [strokePath(s.points)], color: DRAWING_INKS[s.ink].color, size };
    }),
  );
  private readonly shaky = computed(() => this.strokes().some((s) => s.d.length > 1));
  protected readonly frame = shakyFrame(this.shaky);
}
