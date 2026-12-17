/** Mural da amizade: de onde vem cada recado, pra onde vai e o que some. Quem pode ler é testado em tests/firestore.rules.test.ts. */
type Fn = (s: unknown) => void;
const fake = vi.hoisted(() => {
  const listeners: { path: string; next: Fn; on: boolean }[] = [];
  const writes: [string, string, unknown?][] = [];
  const mine: Record<string, string[]> = {};
  const at = (...p: unknown[]) => ({ path: p.map((x) => (typeof x === 'string' ? x : (x as { path?: string }).path)).filter(Boolean).join('/') });
  const sdk = {
    doc: at,
    collection: at,
    query: (ref: { path: string }, ...by: string[]) => ({ path: [ref.path, ...by.filter(Boolean)].join('?') }),
    where: (field: string) => field,
    orderBy: () => '',
    limit: () => '',
    Timestamp: { fromMillis: (n: number) => n },
    onSnapshot: (ref: { path: string }, ...args: unknown[]) => {
      if (typeof args[0] !== 'function') args.shift();
      const l = { path: ref.path, next: args[0] as Fn, on: true };
      listeners.push(l);
      return () => void (l.on = false);
    },
    getDoc: vi.fn(async (_: { path: string }) => ({ exists: () => false, data: () => undefined })),
    getDocs: async (ref: { path: string }) => ({ docs: (mine[ref.path] ?? []).map((path) => ({ ref: { path } })) }),
    setDoc: async () => undefined,
    addDoc: async (ref: { path: string }, data: unknown) => void writes.push(['add', ref.path, data]),
    updateDoc: async (ref: { path: string }, data: unknown) => void writes.push(['update', ref.path, data]),
    deleteDoc: async (ref: { path: string }) => {
      writes.push(['delete', ref.path]);
      throw new Error('negado');
    },
    writeBatch: () => {
      const all: [string, string][] = [];
      return { set: () => undefined, update: () => undefined, delete: (r: { path: string }) => void all.push(['delete', r.path]), commit: async () => void writes.push(...all) };
    },
    arrayRemove: () => null,
    deleteField: () => null,
    serverTimestamp: () => 'AGORA',
    initializeFirestore: () => ({}),
    persistentLocalCache: () => ({}),
    persistentMultipleTabManager: () => ({}),
  };
  return { listeners, writes, mine, sdk };
});
vi.mock('firebase/app', () => ({ initializeApp: () => ({}) }));
vi.mock('firebase/firestore', () => fake.sdk);

import { FirestoreBackend, pairId } from './firestore-backend';
import { LocalBackend } from './local-backend';

const ID = pairId('eu', 'lu');
const COUPLE = `connections/${ID}/mural`;
const FRIENDS = `connections/${ID}/friendship/wall/mural`;
const WEEK = `${FRIENDS}?createdAt`;
const DAY = 86_400_000;
const active = (path: string) => fake.listeners.filter((l) => l.on && l.path === path);
const conn = (relation: string, lu = true) => {
  const all = [{ id: ID, data: () => ({ members: ['eu', 'lu'], relation, confirmedBy: { eu: true, ...(lu ? { lu: true } : {}) } }), metadata: { hasPendingWrites: false } }];
  active('connections?members').at(-1)!.next({ metadata: { fromCache: false }, empty: false, docs: all, forEach: (f: Fn) => all.forEach(f) });
};
const notes = (path: string, all: Record<string, { author?: string; days?: number; drawing?: string }>) => {
  const docs = Object.entries(all).map(([id, n]) => ({
    id, ref: { path: `${path.split('?')[0]}/${id}` },
    data: () => ({ author: n.author ?? 'lu', text: id, ...(n.drawing ? { drawing: n.drawing } : {}), createdAt: { toDate: () => new Date(Date.now() - (n.days ?? 0) * DAY) } }),
  }));
  active(path).at(-1)!.next({ metadata: { fromCache: false }, empty: !docs.length, docs });
};

describe('mural da amizade (Firestore)', () => {
  let b: FirestoreBackend;
  const ids = () => b.murals()['lu']?.map((n) => n.id);

  beforeEach(async () => {
    localStorage.clear();
    fake.listeners.length = fake.writes.length = 0;
    for (const k of Object.keys(fake.mine)) delete fake.mine[k];
    b = new FirestoreBackend();
    await b.start({ uid: 'eu', name: 'Eu', username: 'eu' } as never);
  });
  afterEach(() => b.stop());

  it('um listener por amizade: a última semana, e tudo quando a tela dela abre', () => {
    conn('amizade');
    expect([active(COUPLE).length, active(WEEK).length, active(FRIENDS).length]).toEqual([0, 1, 0]);
    b.openMural('lu');
    b.openMural('lu');
    expect([active(WEEK).length, active(FRIENDS).length]).toEqual([0, 1]);
    conn('amizade');
    expect(fake.listeners.filter((l) => l.path === FRIENDS)).toHaveLength(1);
  });

  it('a tela que abre antes da conexão chegar já pede tudo', () => {
    b.openMural('lu');
    conn('amizade');
    expect([active(WEEK).length, active(FRIENDS).length]).toEqual([0, 1]);
  });

  it('sem os dois confirmarem, nenhum mural', () => {
    conn('amizade', false);
    expect([active(COUPLE), active(WEEK), b.murals()]).toEqual([[], [], {}]);
  });

  it('rebaixar fecha na hora, e os recados do namoro não passam pra amizade', () => {
    conn('namoro');
    notes(COUPLE, { segredo: {} });
    notes(WEEK, { antigo: { days: 2 } });
    expect(ids()).toEqual(['segredo', 'antigo']);
    expect(b.murals()['lu'].map((n) => !!n.friend)).toEqual([false, true]);
    conn('amizade', false);
    expect([active(COUPLE), active(WEEK), b.murals()]).toEqual([[], [], {}]);
    conn('amizade');
    notes(WEEK, { antigo: { days: 2 } });
    expect([active(COUPLE), ids()]).toEqual([[], ['antigo']]);
  });

  it('recado novo vai pro mural da relação de agora, e só o do casal toca o sininho', async () => {
    conn('amizade');
    await b.postToMural('lu', 'oi', null, null, '1;10,500,330');
    expect(fake.writes).toEqual([['add', FRIENDS, { author: 'eu', text: 'oi', drawing: '1;10,500,330', createdAt: 'AGORA' }]]);
    expect(fake.sdk.getDoc.mock.calls.some(([r]) => r.path.includes('/bell/'))).toBe(false);
    conn('namoro');
    await b.postToMural('lu', 'amor');
    expect(fake.writes.at(-1)!.slice(0, 2)).toEqual(['add', COUPLE]);
    expect(fake.sdk.getDoc.mock.calls.some(([r]) => r.path.includes('/bell/'))).toBe(true);
  });

  it('reagir e apagar acham o recado onde ele mora', async () => {
    conn('namoro');
    notes(COUPLE, { c: {} });
    notes(WEEK, { f: { days: 1 } });
    await b.reactToMuralPost('lu', 'f', '💜');
    await b.reactToMuralPost('lu', 'c', '💜');
    await b.deleteMuralPost('lu', 'f').catch(() => undefined);
    expect(fake.writes.map(([a, p]) => [a, p])).toEqual([['update', `${FRIENDS}/f`], ['update', `${COUPLE}/c`], ['delete', `${FRIENDS}/f`]]);
  });

  it('desenho com mais de 30 dias some da tela e é apagado uma vez só, mesmo se o banco recusar', () => {
    conn('amizade');
    b.openMural('lu');
    const all = { novo: { days: 29, drawing: '1;10,500,330' }, velho: { days: 31, drawing: '1;10,500,330' }, texto: { days: 40 } };
    notes(FRIENDS, all);
    notes(FRIENDS, all);
    expect(ids()).toEqual(['novo', 'texto']);
    expect(fake.writes).toEqual([['delete', `${FRIENDS}/velho`]]);
  });

  it('encerrar a conexão apaga os meus recados dos dois murais', async () => {
    conn('amizade');
    fake.mine[`${COUPLE}?author`] = [`${COUPLE}/1`];
    fake.mine[`${FRIENDS}?author`] = [`${FRIENDS}/2`];
    await b.disconnect('lu');
    expect(fake.writes.map(([, p]) => p)).toEqual(expect.arrayContaining([`${COUPLE}/1`, `${FRIENDS}/2`]));
  });
});

describe('mural da amizade (demo)', () => {
  beforeEach(() => localStorage.clear());

  it('mesmo caminho do banco: posta, rebaixa, confirma e volta', async () => {
    const b = new LocalBackend();
    const texts = () => (b.murals()['dany'] ?? []).map((n) => n.text);
    await b.postToMural('ana', 'oi, Ana');
    expect(b.murals()['ana'][0]).toMatchObject({ text: 'oi, Ana', friend: true });
    expect(texts()).toHaveLength(3);
    const state = JSON.parse(localStorage.getItem('mm.data.v2')!);
    state.people.find((p: { id: string }) => p.id === 'dany').relation = 'amizade';
    localStorage.setItem('mm.data.v2', JSON.stringify(state));
    const after = new LocalBackend();
    expect(after.murals()['dany']).toEqual([]);
  });
});
