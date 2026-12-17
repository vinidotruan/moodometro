import { DOCUMENT } from '@angular/common';
import { computed, effect, inject, Injectable, signal } from '@angular/core';
import { Router } from '@angular/router';
import { App } from '@capacitor/app';
import { Capacitor, registerPlugin } from '@capacitor/core';
import { AuthService } from './auth/auth.service';
import { DataService, intimateOpen } from './data.service';
import { storage } from './storage';
import { ThemeService } from './theme.service';
import { widgetContent, WidgetColors, WidgetSnapshot } from './widget-snapshot';
import { widgetPage } from './widget-tap';

/** Ponte dos apps (MoodWidgetPlugin.java e MoodWidgetPlugin.swift): guarda o retrato e redesenha os widgets. */
const MoodWidget = registerPlugin<{
  save(o: { json: string }): Promise<void>;
  /** Só Android. `ask` abre o pedido de permissão de avisos. `widget`: este Android aceita widget na tela de bloqueio. */
  lockScreen(o: { ask: boolean }): Promise<{ allowed: boolean; widget: boolean }>;
  /** Só Android: o último desenho vira o papel de parede da tela de bloqueio. */
  wallpaper(): Promise<void>;
}>('MoodWidget');

/**
 * Widgets da tela inicial e da tela de bloqueio (Android e iPhone). O app deixa no aparelho um retrato do que acabou de ver e
 * o widget lê de lá, e nunca vê login, chave ou foto. Da internet ele só lê o sininho: a hora da última novidade.
 * No navegador não existe widget, e este serviço nem é carregado (veja app.ts).
 */
@Injectable({ providedIn: 'root' })
export class WidgetService {
  private readonly doc = inject(DOCUMENT);
  private readonly auth = inject(AuthService);
  private readonly data = inject(DataService);
  private readonly theme = inject(ThemeService);
  private readonly router = inject(Router);
  readonly supported = Capacitor.isNativePlatform();
  /** Recado e assunto na tela inicial ficam à vista de quem pegar o celular: dá pra desligar no Perfil. */
  readonly showNote = signal(storage.get<boolean>('mm.widget.recado', true) !== false);
  readonly android = Capacitor.getPlatform() === 'android';
  /** Tela de bloqueio: qualquer pessoa lê sem desbloquear. Tudo desligado até a pessoa ligar; o humor só precisa de chave no Android. */
  readonly lockNote = signal(storage.get<boolean>('mm.bloqueio.recado', false) === true);
  readonly lockDrawing = signal(storage.get<boolean>('mm.bloqueio.desenho', false) === true);
  readonly lockCard = signal(storage.get<boolean>('mm.bloqueio.aviso', false) === true);
  /** Este aparelho mostra widget com a tela bloqueada. */
  readonly lockWidget = signal(!this.android);
  readonly hasDrawing = computed(() => {
    const p = this.data.people().find((o) => !o.pending && intimateOpen(o));
    return !!p && !!this.data.murals()[p.id]?.some((n) => !n.friend && !n.mine && n.drawing);
  });
  private last = '';

  constructor() {
    effect(() => storage.set('mm.widget.recado', this.showNote()));
    effect(() => {
      storage.set('mm.bloqueio.recado', this.lockNote());
      storage.set('mm.bloqueio.desenho', this.lockDrawing());
      storage.set('mm.bloqueio.aviso', this.lockCard());
    });
    // A próxima conta neste aparelho não herda o que a anterior deixou à vista na tela de bloqueio.
    effect(() => {
      if (this.auth.ready() && !this.auth.signedIn()) for (const s of [this.lockNote, this.lockDrawing, this.lockCard]) s.set(false);
    });
    effect(() => this.sync());
    if (!this.supported) return;
    if (this.android) this.checkLock().catch(() => undefined);
    // Saindo do app: o conteúdo é o mesmo, mas a hora em que o app viu é a de agora.
    this.doc.addEventListener('visibilitychange', () => {
      if (this.doc.visibilityState === 'hidden') this.sync(true);
    });
    App.addListener('appUrlOpen', ({ url }) => {
      const page = widgetPage(url);
      if (page) this.router.navigateByUrl(page);
    }).catch(() => undefined);
  }

  /** Liga o aviso do humor na tela de bloqueio. `false`: a pessoa não deixou o app mandar avisos. */
  async turnCardOn(): Promise<boolean> {
    const { allowed } = await MoodWidget.lockScreen({ ask: true });
    this.lockCard.set(allowed);
    return allowed;
  }

  useDrawingAsWallpaper(): Promise<void> {
    return MoodWidget.wallpaper();
  }

  /** A permissão pode ter sido tirada nos ajustes do Android: a chave não fica ligada à toa. */
  private async checkLock(): Promise<void> {
    const { allowed, widget } = await MoodWidget.lockScreen({ ask: false });
    this.lockWidget.set(widget);
    if (!allowed) this.lockCard.set(false);
  }

  private sync(refresh = false): void {
    const content = this.auth.ready()
      ? widgetContent({
          signedIn: this.auth.signedIn(),
          loading: this.data.loading(),
          failed: this.data.error() !== null,
          people: this.data.people(),
          murals: this.data.murals(),
          showNote: this.showNote(),
          lock: { note: this.lockNote(), drawing: this.lockDrawing(), card: this.lockCard() },
        })
      : null;
    const cores = this.colors();
    if (!this.supported || !content) return;
    const key = JSON.stringify([content, cores]);
    if (key === this.last && !refresh) return;
    this.last = key;
    const snapshot: WidgetSnapshot = { ...content, cores, vistoEm: new Date().toISOString() };
    // Sem registrar o erro: ele poderia levar o conteúdo junto. A próxima mudança tenta de novo.
    MoodWidget.save({ json: JSON.stringify(snapshot) }).catch(() => (this.last = ''));
  }

  /** As cores de agora, lidas do próprio tema: um tema novo chega ao widget sem mexer nele. */
  private colors(): WidgetColors {
    const theme = this.theme.theme();
    const mood = this.data.people().find((p) => !p.pending && intimateOpen(p))?.mood;
    const probe = this.doc.createElement('i');
    probe.dataset['theme'] = theme;
    probe.hidden = true;
    this.doc.body.append(probe);
    const css = getComputedStyle(probe);
    const read = (v: string) => css.getPropertyValue(v).trim();
    const cores = {
      fundo: read('--mm-surface'), lado: read('--mm-surface-raised'), borda: read('--mm-border-strong'), texto: read('--mm-text'), suave: read('--mm-text-muted'),
      // Humor criado pela pessoa não tem cor própria: usa a do tema, como no resto do app.
      humor: (mood && read(`--mm-mood-${mood}`)) || read('--mm-primary'), sobreHumor: read('--mm-on-mood'),
    };
    probe.remove();
    return cores;
  }
}
