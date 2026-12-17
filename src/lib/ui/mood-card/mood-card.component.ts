import { ChangeDetectionStrategy, Component, computed, input, output, signal } from '@angular/core';
import { Mood, moodColor, MoodDef, moodDef } from '../mood';
import { MoodIconComponent } from '../mood-icon/mood-icon.component';

@Component({
  selector: 'mm-mood-card',
  imports: [MoodIconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '[style.--mood]': 'moodVar()' },
  template: `
    <button type="button" class="card" [attr.data-haptic]="selected() ? null : ''" [class.on]="selected()" [class.wiggle]="tapped()" [attr.aria-pressed]="selected()" (click)="tap()">
      <mm-mood-icon [mood]="mood()" [def]="def()" [size]="48" (animationend)="tapped.set(false)" (animationcancel)="tapped.set(false)" />
      <span class="label">{{ label() }}</span>
    </button>
  `,
  styles: `
    :host { display: block; }
    .card {
      width: 100%; display: flex; flex-direction: column; align-items: center; gap: var(--mm-space-2);
      padding: var(--mm-space-4) var(--mm-space-1) var(--mm-space-3);
      border-radius: var(--mm-radius-md); border: var(--mm-border-width) solid var(--mm-card-border);
      background: var(--mm-surface); color: var(--mm-text); box-shadow: var(--mm-shadow-sm);
      font: inherit; cursor: pointer;
      transition: transform var(--mm-duration) var(--mm-ease), background var(--mm-duration) var(--mm-ease),
        border-color var(--mm-duration), box-shadow var(--mm-duration) var(--mm-ease);
    }
    .card mm-mood-icon { color: var(--mood); }
    /* Com foto no lugar do emoji, o aro guarda a cor do humor. */
    .card mm-mood-icon.photo { box-shadow: 0 0 0 2px var(--mm-surface), 0 0 0 4px var(--mood); }
    .card.on mm-mood-icon.photo { box-shadow: 0 0 0 2px var(--mood); }
    @media (hover: hover) {
      .card:hover { border-color: var(--mood); }
    }
    .card:active { transform: scale(var(--mm-press)); }
    .card.on {
      background: color-mix(in srgb, var(--mood) var(--mm-mood-mix), var(--mm-bg));
      border-color: var(--mood);
      color: var(--mm-on-mood);
      box-shadow: var(--mm-shadow-md);
      transform: translateY(-2px);
    }
    .card.on:active { transform: scale(var(--mm-press)); }
    .card.on mm-mood-icon { color: var(--mm-on-mood); }
    /* A carinha rebola só quando a pessoa toca nela, não toda vez que a tela abre. */
    .card.on.wiggle mm-mood-icon { animation: wiggle 420ms var(--mm-ease); }
    @keyframes wiggle {
      20% { transform: scale(1.18) rotate(-9deg); }
      45% { transform: scale(1.14) rotate(8deg); }
      70% { transform: scale(1.06) rotate(-4deg); }
    }
    .label { font-size: var(--mm-text-xs); font-weight: var(--mm-weight-label); }
  `,
})
export class MoodCardComponent {
  readonly mood = input.required<Mood>();
  /** Definição já resolvida (nome/foto do usuário). */
  readonly def = input<MoodDef | null>(null);
  readonly selected = input(false);
  /** Nome customizado pelo usuário; padrão = nome do humor. */
  readonly customLabel = input<string | undefined>(undefined, { alias: 'label' });
  readonly pick = output<Mood>();

  /** Liga a reboladinha no toque; desliga quando ela acaba. */
  protected readonly tapped = signal(false);

  protected readonly label = computed(() => this.customLabel() ?? this.def()?.label ?? moodDef(this.mood()).label);
  protected readonly moodVar = computed(() => moodColor(this.mood()));

  protected tap(): void {
    this.tapped.set(true);
    this.pick.emit(this.mood());
  }
}
