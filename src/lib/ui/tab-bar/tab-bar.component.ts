import { ChangeDetectionStrategy, Component, input, model } from '@angular/core';

export interface Tab {
  id: string;
  label: string;
}

export const DEFAULT_TABS: Tab[] = [
  { id: 'hoje', label: 'Hoje' },
  { id: 'galeria', label: 'Galeria' },
  { id: 'pessoas', label: 'Pessoas' },
  { id: 'convidar', label: 'Convidar' },
];

@Component({
  selector: 'mm-tab-bar',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <nav aria-label="Navegação principal">
      @for (t of tabs(); track t.id) {
        <button
          type="button"
          [class.on]="active() === t.id"
          [attr.aria-current]="active() === t.id ? 'page' : null"
          (click)="active.set(t.id)"
        >
          {{ t.label }}
        </button>
      }
    </nav>
  `,
  styles: `
    nav {
      display: grid; grid-auto-flow: column; grid-auto-columns: minmax(0, 1fr);
      gap: var(--mm-space-1); padding: var(--mm-space-2);
      border-top: var(--mm-border-width) solid var(--mm-card-border); background: var(--mm-surface);
      box-shadow: var(--mm-shadow-up);
    }
    button {
      min-height: 48px; display: flex; align-items: center; justify-content: center;
      background: none; border: 0; border-radius: var(--mm-radius-pill);
      font: inherit; font-size: var(--mm-text-xs); font-weight: var(--mm-weight-label); color: var(--mm-text-muted); cursor: pointer;
      transition: background var(--mm-duration) var(--mm-ease), color var(--mm-duration) var(--mm-ease);
    }
    button.on { background: var(--mm-primary); color: var(--mm-on-primary); font-weight: 700; }
  `,
})
export class TabBarComponent {
  readonly tabs = input<Tab[]>(DEFAULT_TABS);
  readonly active = model('hoje');
}
