import { effect, Injectable, signal } from '@angular/core';
import { storage } from './storage';

/**
 * "Mostrar quando eu abro muito o mural", neste aparelho. Ligado por padrão. Desligado, o aparelho nem conta as
 * aberturas, esquece a contagem e tira do banco o meu aviso: a outra pessoa deixa de ver os olhinhos.
 */
@Injectable({ providedIn: 'root' })
export class OlhinhosService {
  readonly on = signal(storage.get<boolean>('mm.olhinhos', true) !== false);

  constructor() {
    effect(() => storage.set('mm.olhinhos', this.on()));
  }

  toggle(): void {
    this.on.update((on) => !on);
  }
}
