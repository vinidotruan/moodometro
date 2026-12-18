import { DOCUMENT } from '@angular/common';
import { computed, effect, inject, Injectable, signal } from '@angular/core';
import { storage } from './storage';

export type Theme = 'algodao' | 'brisa' | 'lavanda' | 'mocha';

export interface ThemeDef {
  id: Theme;
  label: string;
  /** Cor de fundo: vai pra meta theme-color e pra amostra no seletor. */
  bg: string;
  /** Cor primária, só pra amostra no seletor. */
  primary: string;
  dark?: boolean;
}

export const THEMES: readonly ThemeDef[] = [
  { id: 'lavanda', label: 'Lavanda', bg: '#f8f5ff', primary: '#dccdfb' },
  { id: 'algodao', label: 'Algodão', bg: '#fff8f2', primary: '#ffd3c2' },
  { id: 'brisa', label: 'Brisa', bg: '#f3faf8', primary: '#bfe6dc' },
  { id: 'mocha', label: 'Mocha', bg: '#1e1e2e', primary: '#cba6f7', dark: true },
];

const DEFAULT_LIGHT: Theme = 'lavanda';
const themeDef = (id: Theme): ThemeDef => THEMES.find((t) => t.id === id) ?? THEMES[0];

/** Tema salvo; valores antigos (ex.: "latte") caem no claro padrão. */
function savedTheme(): Theme | null {
  const saved = storage.get<string | null>('mm.theme', null);
  if (!saved) return null;
  return THEMES.some((t) => t.id === saved) ? (saved as Theme) : DEFAULT_LIGHT;
}

@Injectable({ providedIn: 'root' })
export class ThemeService {
  private readonly doc = inject(DOCUMENT);
  readonly themes = THEMES;
  readonly theme = signal<Theme>(savedTheme() ?? this.systemTheme());
  readonly label = computed(() => {
    const t = themeDef(this.theme());
    return `${t.label} (${t.dark ? 'escuro' : 'claro'})`;
  });

  constructor() {
    effect(() => {
      const t = this.theme();
      this.doc.documentElement.setAttribute('data-theme', t);
      this.doc.querySelector('meta[name="theme-color"]')?.setAttribute('content', themeDef(t).bg);
      storage.set('mm.theme', t);
    });
  }

  /**
   * Troca de tema escolhida num botão: o tema novo se espalha em círculo a partir dele (styles.scss, data-mm-vt).
   * Sem View Transitions (iPhone antigo) ou com movimento reduzido, troca na hora.
   */
  pick(id: Theme, from?: Element | null): void {
    if (id === this.theme()) return;
    const root = this.doc.documentElement;
    const still = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!from || still || typeof this.doc.startViewTransition !== 'function') {
      this.theme.set(id);
      return;
    }
    const r = from.getBoundingClientRect();
    const x = r.left + r.width / 2, y = r.top + r.height / 2;
    const view = this.doc.defaultView;
    const w = view?.innerWidth ?? 0, h = view?.innerHeight ?? 0;
    root.style.setProperty('--mm-vt-x', `${x}px`);
    root.style.setProperty('--mm-vt-y', `${y}px`);
    // Até o canto mais longe do toque.
    root.style.setProperty('--mm-vt-r', `${Math.hypot(Math.max(x, w - x), Math.max(y, h - y))}px`);
    root.dataset['mmVt'] = 'tema';
    const t = this.doc.startViewTransition(() => {
      // A foto nova é tirada logo depois: o atributo tem que mudar aqui, sem esperar o effect.
      root.setAttribute('data-theme', id);
      this.theme.set(id);
    });
    const done = () => {
      delete root.dataset['mmVt'];
      for (const v of ['--mm-vt-x', '--mm-vt-y', '--mm-vt-r']) root.style.removeProperty(v);
    };
    t.finished.then(done, done);
  }

  /** Passa pro próximo tema da lista (botão da tela de entrada). */
  toggle(): void {
    this.theme.update((t) => THEMES[(THEMES.findIndex((x) => x.id === t) + 1) % THEMES.length].id);
  }

  private systemTheme(): Theme {
    try {
      return matchMedia('(prefers-color-scheme: dark)').matches ? 'mocha' : DEFAULT_LIGHT;
    } catch {
      return DEFAULT_LIGHT;
    }
  }
}
