/**
 * Olhinhos com o app de verdade (FirestoreBackend) dos dois lados, contra o emulador com as regras atuais:
 * o Bob avisa, a Alice abre o aviso cifrado, o aviso novo troca o velho sem update, e desfazer a conexão limpa.
 *   npm run test:rules
 */
import { initializeTestEnvironment, RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { readFileSync } from 'node:fs';
import { collection, doc, Firestore, getDocs, setDoc, Timestamp } from 'firebase/firestore';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => ({ db: null as unknown }));
vi.mock('../src/app/core/firebase', () => ({ firestore: async () => h.db, eraseLocalFirestore: async () => undefined }));

import { FirestoreBackend } from '../src/app/core/backend/firestore-backend';
import { account, publishKeys } from './contas';

const CONN = 'alice_bob';
let env: RulesTestEnvironment;
const running: FirestoreBackend[] = [];
const mem = new Map<string, string>();

const asAdmin = (fn: (db: Firestore) => Promise<unknown>) =>
  env.withSecurityRulesDisabled(async (c) => void (await fn(c.firestore() as unknown as Firestore)));
/** Os avisos no servidor: uid → texto cifrado. */
async function stored(): Promise<Record<string, string>> {
  let out: Record<string, string> = {};
  await asAdmin(async (db) => {
    out = Object.fromEntries((await getDocs(collection(db, 'connections', CONN, 'peek'))).docs.map((d) => [d.id, d.data()['sealed'] as string]));
  });
  return out;
}

async function open(uid: 'alice' | 'bob'): Promise<FirestoreBackend> {
  const db = env.authenticatedContext(uid, { email: `${uid}@usuarios.moodometro.app` }).firestore() as unknown as Firestore;
  h.db = db;
  const b = new FirestoreBackend();
  running.push(b);
  await b.start({ uid, name: uid, username: uid }, await account(uid));
  await vi.waitFor(() => expect(b.people()[0]?.ready.name && b.people()[0].security?.state).toBe('ok'), 5000);
  return b;
}

beforeAll(async () => {
  // Projeto só deste arquivo: outro arquivo com 'demo-moodometro' e a mesma conexão alice_bob pode deixar no emulador
  // uma escuta já fechada; ao apagar a conexão o emulador tropeça nela, a gravação volta UNKNOWN depois de aplicada,
  // o SDK reenvia e leva PERMISSION_DENIED (StreamTransportClosedException no firestore-debug.log).
  env = await initializeTestEnvironment({ projectId: 'demo-olhinhos-app', firestore: { rules: readFileSync('firestore.rules', 'utf8') } });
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
  await asAdmin(async (db) => {
    const at = Timestamp.now();
    await publishKeys(db, ['alice', 'bob']);
    for (const uid of ['alice', 'bob']) {
      await setDoc(doc(db, 'users', uid), { name: uid });
      await setDoc(doc(db, 'usernames', uid), { uid, updatedAt: at });
    }
    await setDoc(doc(db, 'connections', CONN), { members: ['alice', 'bob'], relation: 'namoro', confirmedBy: { alice: true, bob: true }, createdAt: at, updatedAt: at });
  });
});
afterEach(() => {
  running.splice(0).forEach((b) => b.stop());
});

describe('olhinhos no app', () => {
  it('o Bob avisa, a Alice lê a hora; o banco só tem texto cifrado e pequeno', async () => {
    const alice = await open('alice');
    const bob = await open('bob');
    await vi.waitFor(() => expect(bob.peeks()['alice']).toEqual({ theirs: null, mine: null }), 5000);
    await bob.setPeek('alice', 1_000_000);
    await vi.waitFor(() => expect(alice.peeks()['bob']).toEqual({ theirs: 1_000_000, mine: null }), 5000);
    await vi.waitFor(() => expect(bob.peeks()['alice']?.mine).toBe(1_000_000), 5000);
    const sealed = (await stored())['bob'];
    expect(sealed.length).toBeLessThanOrEqual(300);
    expect(sealed).not.toContain('1000000');
  });

  it('aviso novo troca o velho (apaga e cria), e null tira', async () => {
    const alice = await open('alice');
    const bob = await open('bob');
    await vi.waitFor(() => expect(bob.peeks()['alice']).toBeDefined(), 5000);
    await bob.setPeek('alice', 1000);
    await vi.waitFor(() => expect(bob.peeks()['alice']?.mine).toBe(1000), 5000);
    await bob.setPeek('alice', 2000);
    await vi.waitFor(() => expect(alice.peeks()['bob']?.theirs).toBe(2000), 5000);
    await bob.setPeek('alice', null);
    await vi.waitFor(() => expect(alice.peeks()['bob']?.theirs).toBeNull(), 5000);
    expect(await stored()).toEqual({});
  });

  it('desfazer a conexão apaga o aviso dos dois e a contagem sai do aparelho ao sair', async () => {
    const alice = await open('alice');
    const bob = await open('bob');
    await vi.waitFor(() => expect(alice.peeks()['bob']).toBeDefined(), 5000);
    await vi.waitFor(() => expect(bob.peeks()['alice']).toBeDefined(), 5000);
    await bob.setPeek('alice', 1000);
    await alice.setPeek('bob', 3000);
    await vi.waitFor(async () => expect(Object.keys(await stored()).sort()).toEqual(['alice', 'bob']), 5000);
    await alice.disconnect('bob');
    expect(await stored()).toEqual({});

    mem.set('mm.espiadas.alice', JSON.stringify({ bob: { base: 1, n: 3 } }));
    alice.forgetAccount('alice');
    expect(mem.has('mm.espiadas.alice')).toBe(false);
  });
});
