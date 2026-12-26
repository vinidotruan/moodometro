import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { peekKey } from './account-storage';
import { AuthService } from './auth/auth.service';
import { DataService } from './data.service';
import { KeysService } from './e2e/keys.service';
import { OlhinhosService } from './olhinhos.service';

describe('interruptor dos olhinhos', () => {
  beforeEach(() => localStorage.removeItem('mm.olhinhos'));
  afterEach(() => {
    localStorage.removeItem('mm.olhinhos');
    localStorage.removeItem(peekKey('u1'));
  });

  it('começa ligado e lembra quando a pessoa desliga', () => {
    const o = TestBed.inject(OlhinhosService);
    expect(o.on()).toBe(true);
    o.toggle();
    TestBed.tick();
    expect(localStorage.getItem('mm.olhinhos')).toBe('false');
    TestBed.resetTestingModule();
    expect(TestBed.inject(OlhinhosService).on()).toBe(false);
  });

  it('desligado, esquece a contagem do aparelho e tira o meu aviso do banco', async () => {
    TestBed.configureTestingModule({
      providers: [
        { provide: AuthService, useValue: { ready: signal(false), user: signal({ uid: 'u1' }), hideName: async () => undefined } },
        { provide: KeysService, useValue: { identity: signal(null) } },
      ],
    });
    const data = TestBed.inject(DataService);
    // Backend falso no lugar do Firestore: só o que a contagem dos olhinhos usa.
    const peeks = signal<Record<string, { theirs: number | null; mine: number | null }>>({ p1: { theirs: null, mine: 1000 } });
    const setPeek = vi.fn(async (id: string, at: number | null) => peeks.update((m) => ({ ...m, [id]: { theirs: null, mine: at } })));
    const backend = { peeks, setPeek, stop: () => undefined, keyReplaced: signal(false), nameSafe: signal(false) };
    Object.assign(data, { backend, loading: signal(false), people: signal([]), murals: signal({}) });
    localStorage.setItem(peekKey('u1'), JSON.stringify({ p1: { base: 0, n: 12 } }));
    TestBed.tick();
    expect(setPeek).not.toHaveBeenCalled();

    TestBed.inject(OlhinhosService).toggle();
    TestBed.tick();
    await Promise.resolve();
    expect(setPeek).toHaveBeenCalledTimes(1);
    expect(peeks()['p1'].mine).toBeNull();
    expect(localStorage.getItem(peekKey('u1'))).toBeNull();
  });
});
