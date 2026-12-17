/** Sininho do widget: quem cria, quem toca e quando some. As regras dele são testadas em tests/bells.rules.test.ts. */
type Fn = (s: unknown) => void;
const fake = vi.hoisted(() => {
  const listeners: { path: string; next: Fn; error: Fn; on: boolean }[] = [];
  const docs: Record<string, Record<string, unknown>> = {};
  const writes: [string, string, unknown?][] = [];
  const at = (...p: unknown[]) => ({ path: p.slice(1).join('/') });
  const refused = { path: '' };
  const sdk = {
    doc: at,
    collection: at,
    query: (ref: { path: string }, ...by: string[]) => ({ path: [ref.path, ...by.filter(Boolean)].join('?') }),
    where: (field: string) => field,
    orderBy: () => '',
    limit: () => '',
    Timestamp: { fromMillis: (n: number) => n },
    deleteDoc: async () => undefined,
    onSnapshot: (ref: { path: string }, ...args: unknown[]) => {
      if (typeof args[0] !== 'function') args.shift();
      const l = { path: ref.path, next: args[0] as Fn, error: args[1] as Fn, on: true };
      listeners.push(l);
      return () => void (l.on = false);
    },
    getDoc: async (ref: { path: string }) => refused.path && ref.path.startsWith(refused.path) ? Promise.reject(new Error('negado')) : ({ exists: () => ref.path in docs, data: () => docs[ref.path] }),
    getDocs: async () => ({ docs: [] }),
    setDoc: async (ref: { path: string }, data: unknown) => {
      if (refused.path && ref.path.startsWith(refused.path)) throw new Error('negado');
      writes.push(['set', ref.path, data]);
    },
    updateDoc: async () => undefined,
    addDoc: async (ref: { path: string }, data: unknown) => void writes.push(['add', ref.path, data]),
    writeBatch: () => {
      const mine: [string, string][] = [];
      return { set: () => undefined, delete: (r: { path: string }) => void mine.push(['delete', r.path]), commit: async () => void writes.push(...mine) };
    },
    arrayRemove: () => null,
    serverTimestamp: () => 'AGORA',
    initializeFirestore: () => ({}),
    persistentLocalCache: () => ({}),
    persistentMultipleTabManager: () => ({}),
  };
  return { listeners, docs, writes, refused, sdk, native: true };
});
vi.mock('firebase/app', () => ({ initializeApp: () => ({}) }));
vi.mock('firebase/firestore', () => fake.sdk);
vi.mock('@capacitor/core', () => ({ Capacitor: { isNativePlatform: () => fake.native } }));

import { FirestoreBackend, pairId } from './firestore-backend';

const ID = pairId('eu', 'lu');
const MINE = `connections/${ID}/bell/eu`;
const THEIRS = `connections/${ID}/bell/lu`;
const ADDRESS = 'a'.repeat(32);
const active = (path: string) => fake.listeners.filter((l) => l.on && l.path === path);
const doc = (path: string, data: object | null, fromCache = false) =>
  active(path).at(-1)!.next({ metadata: { fromCache }, exists: () => !!data, data: () => data ?? undefined });
const conn = (relation: string, lu = true) => {
  const all = [{ id: ID, data: () => ({ members: ['eu', 'lu'], relation, confirmedBy: { eu: true, ...(lu ? { lu: true } : {}) } }), metadata: { hasPendingWrites: false } }];
  active('connections?members').at(-1)!.next({ metadata: { fromCache: false }, empty: false, docs: all, forEach: (f: Fn) => all.forEach(f) });
};
const rang = () => fake.writes.filter(([, p]) => p.startsWith('bells/'));
const settle = () => new Promise((r) => setTimeout(r));
const stamp = (iso: string) => ({ toDate: () => new Date(iso) });

describe('sininho do widget', () => {
  let b: FirestoreBackend;
  const open = async (native = true) => {
    fake.native = native;
    b = new FirestoreBackend();
    await b.start({ uid: 'eu', name: 'Eu', username: 'eu' } as never);
    fake.writes.length = 0;
    conn('namoro');
  };
  beforeEach(() => {
    localStorage.clear();
    fake.listeners.length = fake.writes.length = 0;
    fake.refused.path = '';
    for (const k of Object.keys(fake.docs)) delete fake.docs[k];
  });
  afterEach(() => b.stop());

  it('no celular cria um endereço de 128 bits; no site não', async () => {
    await open();
    doc(MINE, null, true);
    expect(fake.writes).toEqual([]);
    doc(MINE, null);
    expect(fake.writes).toEqual([['set', MINE, { address: expect.stringMatching(/^[0-9a-f]{32}$/) }]]);
    b.stop();
    fake.listeners.length = 0;
    await open(false);
    expect(active(MINE)).toEqual([]);
  });

  it('entrega ao widget o endereço e a hora já vista', async () => {
    await open();
    expect(b.people()[0].ready.bell).toBe(false);
    doc(MINE, { address: ADDRESS });
    doc(`bells/${ADDRESS}`, { at: stamp('2026-12-17T15:00:00.123Z') });
    expect(b.people()[0].ready.bell).toBe(true);
    expect(b.people()[0].bell).toEqual({ url: expect.stringMatching(new RegExp(`/documents/bells/${ADDRESS}$`)), at: '2026-12-17T15:00:00.123Z' });
  });

  it('regras antigas recusam: segue sem sininho e não tenta de novo', async () => {
    await open();
    fake.refused.path = MINE;
    doc(MINE, null);
    await settle();
    doc(MINE, null);
    await settle();
    expect(fake.writes).toEqual([]);
    expect([b.people()[0].bell, b.people()[0].ready.bell]).toEqual([null, true]);
  });

  it('apagado pela outra pessoa não volta, e some quando o namoro fecha', async () => {
    await open();
    doc(MINE, { address: ADDRESS });
    doc(`bells/${ADDRESS}`, null);
    doc(MINE, null);
    expect(fake.writes).toEqual([]);
    expect(b.people()[0].bell).toBeNull();
    conn('namoro', false);
    expect([active(MINE), active(`bells/${ADDRESS}`)]).toEqual([[], []]);
  });

  it('recado toca o sininho do par só com a hora; falhar não impede o recado', async () => {
    await open(false);
    fake.docs[THEIRS] = { address: ADDRESS };
    await b.postToMural('lu', 'segredo');
    await settle();
    expect(rang()).toEqual([['set', `bells/${ADDRESS}`, { at: 'AGORA' }]]);
    fake.refused.path = 'bells/';
    await expect(b.postToMural('lu', 'outro')).resolves.toBeUndefined();
    await settle();
    expect(rang()).toHaveLength(1);
  });

  it('humor toca só pra quem pode ver', async () => {
    await open(false);
    fake.docs[THEIRS] = { address: ADDRESS };
    b.updateDraft({ mood: 'alegre', viewers: [] });
    await b.shareMood();
    await settle();
    expect(rang()).toEqual([]);
    b.updateDraft({ viewers: ['lu'] });
    await b.shareMood();
    await settle();
    expect(rang()).toHaveLength(1);
  });

  it('desfazer apaga os dois sininhos antes da conexão', async () => {
    await open();
    fake.docs[MINE] = { address: ADDRESS };
    fake.docs[THEIRS] = { address: 'b'.repeat(32) };
    await b.disconnect('lu');
    const gone = fake.writes.map(([, p]) => p);
    for (const p of [MINE, THEIRS, `bells/${ADDRESS}`, `bells/${'b'.repeat(32)}`]) expect(gone.indexOf(p)).toBeGreaterThanOrEqual(0);
    expect(gone.indexOf(THEIRS)).toBeLessThan(gone.indexOf(`connections/${ID}`));
  });

  it('sem conseguir ler o sininho, desfazer não deixa endereço para trás', async () => {
    await open();
    fake.refused.path = `connections/${ID}/bell`;
    await b.disconnect('lu');
    const gone = fake.writes.map(([, p]) => p);
    expect(gone).toEqual(expect.arrayContaining([MINE, THEIRS, `connections/${ID}`]));
  });
});
