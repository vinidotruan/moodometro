import { ChangeDetectionStrategy, Component, input, model } from '@angular/core';

/** Chip alternável: assuntos ("Trabalho", "Nós dois"), quem vê o humor etc. */
@Component({
  selector: 'mm-chip',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <button
      type="button"
      class="chip"
      data-haptic
      [class.on]="selected()"
      [attr.aria-pressed]="selected()"
      [disabled]="disabled()"
      (click)="selected.set(!selected())"
    >
      <ng-content />
    </button>
  `,
  styles: `
    :host { display: inline-flex; }
    .chip {
      min-height: var(--mm-touch); padding: 0 var(--mm-space-4);
      border-radius: var(--mm-radius-pill);
      border: 0;
      background: var(--mm-surface-raised); color: var(--mm-text);
      font: inherit; font-size: var(--mm-text-sm); font-weight: 600; cursor: pointer;
      transition: transform var(--mm-duration) var(--mm-ease), background var(--mm-duration) var(--mm-ease), color var(--mm-duration) var(--mm-ease);
    }
    @media (hover: hover) {
      .chip:hover:not(:disabled):not(.on) { background: color-mix(in srgb, var(--mm-surface-raised) 88%, var(--mm-text)); }
    }
    .chip:active:not(:disabled) { transform: scale(var(--mm-press)); }
    .chip.on { background: var(--mm-primary); color: var(--mm-on-primary); }
    .chip:disabled { opacity: 0.55; cursor: not-allowed; }
  `,
})
export class ChipComponent {
  readonly selected = model(false);
  readonly disabled = input(false);
}
