/**
 * O app de verdade (FirestoreBackend) apagando desenhos e fotos a caminho vencidos (`expireAt`), contra o emulador
 * com as regras atuais:  npm run test:rules
 * As fotos a caminho daqui têm `createdAt` recente: assim quem apaga é só clearExpired, não o clearPassing antigo.
 */
import { initializeTestEnvironment, RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { readFileSync } from 'node:fs';
import { collection, CollectionReference, doc, Firestore, getDocs, setDoc, Timestamp } from 'firebase/firestore';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => ({ db: null as unknown }));
vi.mock('../src/app/core/firebase', () => ({ firestore: async () => h.db, eraseLocalFirestore: async () => undefined }));

import { EXPIRED_SWEEP_MAX, FirestoreBackend } from '../src/app/core/backend/firestore-backend';
import { account, publishKeys } from './contas';

const CONN = 'alice_bob';
const S = `v1.AAAAAAAA.${'A'.repeat(200)}`;
const H = 'h'.repeat(43);
const days = (n: number) => Timestamp.fromMillis(Date.now() + n * 864e5);
const pic = (n: number) => `p${String(n).padStart(21, '0')}`;

let env: RulesTestEnvironment;
let b: FirestoreBackend | undefined;
const mem = new Map<string, string>();

const asAdmin = (fn: (db: Firestore) => Promise<unknown>) =>
  env.withSecurityRulesDisabled(async (c) => void (await fn(c.firestore() as unknown as Firestore)));
const couple = (db: Firestore) => collection(db, 'connections', CONN, 'mural');
const friend = (db: Firestore) => collection(db, 'connections', CONN, 'friendship', 'wall', 'mural');
const passing = (db: Firestore) => collection(db, 'connections', CONN, 'passing');
/** O que sobrou no servidor, em cada coleção. */
async function left(): Promise<Record<string, string[]>> {
  const out: Record<string, string[]> = {};
  await asAdmin(async (db) => {
    for (const [name, col] of [['casal', couple], ['amizade', friend], ['passando', passing]] as const)
      out[name] = (await getDocs(col(db) as CollectionReference)).docs.map((d) => d.id).sort();
  });
  return out;
}

const drawing = (old: boolean) => ({ author: 'bob', sealed: S, commit: H, createdAt: old ? days(-40) : Timestamp.now(), expireAt: old ? days(-9.5) : days(30.5) });
const photo = (old: boolean) => ({ author: 'bob', sealed: S, createdAt: days(-1), expireAt: old ? days(-2) : days(6.5) });

async function seed(oldPhotos: number): Promise<void> {
  await asAdmin(async (db) => {
    const at = Timestamp.now();
    await publishKeys(db, ['alice', 'bob']);
    for (const uid of ['alice', 'bob']) {
      await setDoc(doc(db, 'users', uid), { name: uid });
      await setDoc(doc(db, 'usernames', uid), { uid, updatedAt: at });
    }
    await setDoc(doc(db, 'connections', CONN), { members: ['alice', 'bob'], relation: 'namoro', confirmedBy: { alice: true, bob: true }, createdAt: at, updatedAt: at });
    await setDoc(doc(couple(db), 'velho'), drawing(true));
    await setDoc(doc(couple(db), 'novo'), drawing(false));
    await setDoc(doc(couple(db), 'texto'), { author: 'bob', sealed: S, commit: H, createdAt: days(-40) });
    await setDoc(doc(friend(db), 'velho'), drawing(true));
    await setDoc(doc(passing(db), pic(0)), photo(false));
    for (let i = 1; i <= oldPhotos; i++) await setDoc(doc(passing(db), pic(i)), photo(true));
  });
}

/** Abre o app como Alice. */
async function open(): Promise<FirestoreBackend> {
  const db = env.authenticatedContext('alice', { email: 'alice@usuarios.moodometro.app' }).firestore() as unknown as Firestore;
  h.db = db;
  b = new FirestoreBackend();
  await b.start({ uid: 'alice', name: 'Alice', username: 'alice' }, await account('alice'));
  await vi.waitFor(() => expect(b!.people()[0]?.ready.name && b!.people()[0].security?.state).toBe('ok'), 5000);
  return b;
}

beforeAll(async () => {
  env = await initializeTestEnvironment({ projectId: 'demo-moodometro', firestore: { rules: readFileSync('firestore.rules', 'utf8') } });
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => mem.get(k) ?? null,
    setItem: (k: string, v: string) => void mem.set(k, String(v)),
    removeItem: (k: string) => void mem.delete(k),
  });
});
afterAll(async () => {
  vi.unstubAllGlobals();
  await env.cleanup();
});
beforeEach(async () => {
  mem.clear();
  await env.clearFirestore();
});
afterEach(() => {
  b?.stop();
  b = undefined;
});

describe('vencidos sem TTL', () => {
  it('a Alice abre o app e some o desenho vencido do Bob (casal e amizade) e as fotos vencidas; o resto fica', async () => {
    await seed(3);
    await open();
    await vi.waitFor(async () => expect(await left()).toEqual({ casal: ['novo', 'texto'], amizade: [], passando: [pic(0)] }), 8000);
    await vi.waitFor(() => expect(mem.get('mm.vencidos.alice')).toBe(String(Math.floor(Date.now() / 864e5))), 3000);
  });

  it(`apaga no máximo ${EXPIRED_SWEEP_MAX} por vez e continua na próxima vez que o app abrir`, async () => {
    await seed(EXPIRED_SWEEP_MAX + 3);
    await open();
    // 2 desenhos + 198 fotos = 200; sobram 5 fotos vencidas e a nova.
    await vi.waitFor(async () => expect((await left()).passando).toHaveLength(6), 10000);
    expect((await left()).amizade).toEqual([]);
    expect(mem.has('mm.vencidos.alice')).toBe(false);
    b!.stop();
    await open();
    await vi.waitFor(async () => expect((await left()).passando).toEqual([pic(0)]), 8000);
  });

  it('celular com o relógio 10 dias adiantado: quem diz que horas são é o servidor', async () => {
    await seed(1);
    const real = Date.now();
    vi.spyOn(Date, 'now').mockImplementation(() => real + 10 * 864e5);
    try {
      await open();
      await vi.waitFor(async () => expect((await left()).passando).toEqual([pic(0)]), 8000);
      await vi.waitFor(() => expect(mem.has('mm.vencidos.alice')).toBe(true), 3000);
      // A foto que o Bob mandou agora (vence em 6,5 dias) e o desenho novo continuam.
      expect(await left()).toEqual({ casal: ['novo', 'texto'], amizade: [], passando: [pic(0)] });
    } finally {
      vi.mocked(Date.now).mockRestore();
    }
  });

  it('roda uma vez por dia neste aparelho', async () => {
    await seed(1);
    await open();
    await vi.waitFor(async () => expect((await left()).passando).toEqual([pic(0)]), 8000);
    await vi.waitFor(() => expect(mem.has('mm.vencidos.alice')).toBe(true), 3000);
    b!.stop();
    await asAdmin((db) => setDoc(doc(passing(db), pic(7)), photo(true)));
    await open();
    await new Promise((r) => setTimeout(r, 2500));
    expect((await left()).passando).toEqual([pic(0), pic(7)]);
  });
});
