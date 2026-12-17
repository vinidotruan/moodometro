import { ChangeDetectionStrategy, Component, computed, input, model } from '@angular/core';
import { pending, SkeletonComponent } from '../skeleton/skeleton.component';

let nextId = 0;

/** "O que eu quero hoje": uma barrinha de menos ↔ mais (carinho, comida, conversa…). */
@Component({
  selector: 'mm-want-slider',
  imports: [SkeletonComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '[style.--fill]': 'fill()' },
  template: `
    <label class="label" [attr.for]="id">{{ label() }}</label>
    @if (loading()) {
      <!-- O nome e as pontas já são conhecidos; só a posição da barrinha ainda não chegou. -->
      <div class="wait"><mm-skeleton shape="pill" height="8px" /></div>
    } @else {
      <input
        [id]="id"
        type="range"
        data-haptic
        min="0"
        max="100"
        [class.arrive]="state.late()"
        [step]="step()"
        [value]="value()"
        [disabled]="disabled()"
        [attr.aria-valuetext]="valueText()"
        (input)="value.set(+$any($event.target).value)"
      />
    }
    <div class="ends" aria-hidden="true">
      <span>{{ low() }}</span><span>{{ high() }}</span>
    </div>
  `,
  styles: `
    :host { display: flex; flex-direction: column; gap: var(--mm-space-1); }
    .label { font-weight: var(--mm-weight-label); font-size: var(--mm-text-md); }
    .ends { display: flex; justify-content: space-between; font-size: var(--mm-text-xs); color: var(--mm-text-muted); }
    input[type='range'] {
      -webkit-appearance: none; appearance: none; width: 100%; height: var(--mm-touch);
      background: transparent; margin: 0; cursor: pointer;
    }
    input[type='range']::-webkit-slider-runnable-track {
      height: 8px; border-radius: var(--mm-radius-pill);
      background: linear-gradient(to right, var(--mm-primary-strong) var(--fill), var(--mm-surface-raised) var(--fill));
    }
    input[type='range']::-moz-range-track { height: 8px; border-radius: var(--mm-radius-pill); background: var(--mm-surface-raised); }
    input[type='range']::-moz-range-progress { height: 8px; border-radius: var(--mm-radius-pill); background: var(--mm-primary-strong); }
    input[type='range']::-webkit-slider-thumb {
      -webkit-appearance: none; width: 26px; height: 26px; margin-top: -9px; border-radius: 50%;
      background: var(--mm-thumb); border: 0; box-shadow: 0 2px 8px color-mix(in srgb, var(--mm-text) 25%, transparent);
    }
    input[type='range']::-moz-range-thumb {
      width: 26px; height: 26px; border-radius: 50%; background: var(--mm-thumb); border: 0;
      box-shadow: 0 2px 8px color-mix(in srgb, var(--mm-text) 25%, transparent);
    }
    input[type='range']:disabled { opacity: 0.55; cursor: not-allowed; }
    .wait { height: var(--mm-touch); display: flex; align-items: center; }
    .wait mm-skeleton { width: 100%; }
    .arrive { animation: arrive 180ms var(--mm-ease); }
    @keyframes arrive { from { opacity: 0; } }
  `,
})
export class WantSliderComponent {
  readonly label = input.required<string>();
  readonly low = input('Menos');
  readonly high = input('Mais');
  readonly value = model(50);
  readonly step = input(5);
  readonly disabled = input(false);
  /** O valor ainda não chegou: fica a trilha em bloco, sem a bolinha, e não dá pra mexer. */
  readonly loading = input(false);
  protected readonly state = pending(() => !this.loading());

  protected readonly id = `mm-want-${nextId++}`;
  protected readonly fill = computed(() => `${this.value()}%`);
  protected readonly valueText = computed(() => {
    const v = this.value();
    if (v <= 20) return `Bem ${this.low().toLowerCase()}`;
    if (v >= 80) return `Bem ${this.high().toLowerCase()}`;
    if (v < 45) return this.low();
    if (v > 55) return this.high();
    return 'No meio';
  });
}
