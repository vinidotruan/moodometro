import { DOCUMENT } from '@angular/common';
import { effect, inject, Injectable, signal } from '@angular/core';
import { Capacitor } from '@capacitor/core';
import { Haptics, NotificationType } from '@capacitor/haptics';
import { storage } from './storage';

/** Duração em ms. Curtinho de propósito: é pra sentir o toque, não pra parecer notificação. */
const TAP = 10;
const SELECT = 18;
const TICK = 6;
/** Intervalo mínimo entre os tiques da barrinha, pra não virar zumbido. */
const TICK_GAP = 45;

const PRESSABLE = 'button, a[href], summary, input[type="radio"], input[type="checkbox"], label:has(input[type="file"])';

/**
 * Tremidinha ao tocar. No APK usa o motor do aparelho; na web usa navigator.vibrate, que existe no
 * Chrome do Android e não existe no iPhone (lá fica sem vibrar, sem erro).
 *
 * Escuta o documento inteiro, então botão novo já nasce com vibração e os componentes de lib/ui
 * continuam sem saber do Capacitor.
 */
@Injectable({ providedIn: 'root' })
export class HapticsService {
  private readonly doc = inject(DOCUMENT);
  readonly supported = Capacitor.isNativePlatform() || webCanVibrate();
  readonly enabled = signal(storage.get<boolean>('mm.haptics', true) !== false);
  private lastTick = 0;

  constructor() {
    effect(() => storage.set('mm.haptics', this.enabled()));
  }

  /** Liga a escuta uma vez, na abertura do app. */
  start(): void {
    if (!this.supported) return;
    // "click" e não "pointerdown": assim não treme quando o dedo só está rolando a tela.
    this.doc.addEventListener('click', (e) => this.onClick(e), { capture: true, passive: true });
    this.doc.addEventListener('input', (e) => this.onInput(e), { capture: true, passive: true });
  }

  toggle(): void {
    this.enabled.update((on) => !on);
    this.vibrate(SELECT);
  }

  /** Deu certo algo importante (humor compartilhado, conexão aceita). */
  success(): void {
    if (this.supported && this.enabled()) Haptics.notification({ type: NotificationType.Success }).catch(() => undefined);
  }

  private onClick(e: Event): void {
    const el = e.target instanceof Element ? e.target.closest(PRESSABLE) : null;
    if (!el) return;
    // Escolha que liga e desliga (humor, chip, tema) é um pouco mais firme que um toque comum.
    this.vibrate(el.hasAttribute('aria-pressed') ? SELECT : TAP);
  }

  private onInput(e: Event): void {
    if (!(e.target instanceof HTMLInputElement) || e.target.type !== 'range') return;
    if (e.timeStamp - this.lastTick < TICK_GAP) return;
    this.lastTick = e.timeStamp;
    this.vibrate(TICK);
  }

  private vibrate(duration: number): void {
    if (this.supported && this.enabled()) Haptics.vibrate({ duration }).catch(() => undefined);
  }
}

/** No computador o navegador até tem a função, mas não tem motor: só vale em tela de toque. */
function webCanVibrate(): boolean {
  try {
    return typeof navigator.vibrate === 'function' && matchMedia('(pointer: coarse)').matches;
  } catch {
    return false;
  }
}
