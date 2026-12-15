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
