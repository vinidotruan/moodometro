/**
 * Conta única com o Círculo (app de hábitos): mesmo login e mesmo banco, os dados do Círculo em `apps/circulo`.
 * O app de verdade (FirestoreBackend) contra o emulador:
 *  - com as regras juntas (Moodômetro + bloco do Círculo), que vêm de fora do repositório:
 *      REGRAS_JUNTAS=<caminho do firestore.rules juntado> npm run test:rules
 *    Sem a variável, essa parte é pulada (o bloco do Círculo é do repositório do Círculo).
 *  - com as regras deste repositório, sem o bloco do Círculo (como a produção hoje).
 */
import { initializeTestEnvironment, RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { readFileSync } from 'node:fs';
import { doc, Firestore, getDoc, setDoc, Timestamp } from 'firebase/firestore';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => ({ db: null as unknown }));
vi.mock('../src/app/core/firebase', () => ({ firestore: async () => h.db, eraseLocalFirestore: async () => undefined }));

import * as FS from 'firebase/firestore';
import { circuloWeeks, deleteCirculoData } from '../src/app/core/backend/circulo-limpeza';
import { FirestoreBackend } from '../src/app/core/backend/firestore-backend';
import { account, publishKeys } from './contas';

const JUNTAS = process.env['REGRAS_JUNTAS'];
const CONN = 'alice_bob';
const S = `v1.AAAAAAAA.${'A'.repeat(200)}`;
const H = 'h'.repeat(43);
const ADDRESS = 'a'.repeat(32);
const ALICE = { uid: 'alice', name: 'Alice', username: 'alice' };
const mem = new Map<string, string>();
let b: FirestoreBackend | undefined;

const C = (path: string) => `apps/circulo/${path}`;
const [W0, , , , , W5] = circuloWeeks(Date.now());

/** Tudo o que a Alice tem no Círculo: some quando ela exclui a conta. */
const ALICE_CIRCULO = [
  'users/alice', 'users/alice/habits/h1', 'users/alice/habitWeeks/w1', 'users/alice/keys/bob', 'users/alice/blocks/carol',
  'users/alice/moodPhotos/m1', 'publicKeys/alice', 'lockedKeys/alice', 'statuses/alice', 'usernames/alice',
  'requests/alice_carol', 'invites/conv1',
  `connections/${CONN}`, `connections/${CONN}/names/alice`, `connections/${CONN}/names/bob`, `connections/${CONN}/mood/bob`,
  `connections/${CONN}/habitAsk/alice`, `connections/${CONN}/habitDays/alice_${W0}`, `connections/${CONN}/points/bob_${W5}`,
  // Semana bem velha (a varredura do Círculo não rodou): já venceu, então dá pra achar.
  `connections/${CONN}/habitDays/bob_2025-W01`,
  `connections/${CONN}/bell/alice`, `bells/${ADDRESS}`,
  `connections/${CONN}/recados/daAlice`, `connections/${CONN}/recados/doBob`, `connections/${CONN}/friendship/wall/recados/daAlice`,
  `connections/${CONN}/fotosACaminho/p1`, `connections/${CONN}/pedidosFoto/a1`,
].map(C);
/** Do Bob no Círculo, fora da conexão: fica. */
const BOB_CIRCULO = ['users/bob', 'publicKeys/bob', 'usernames/bob', 'users/bob/habits/h2'].map(C);

function circuloDoc(path: string): Record<string, unknown> {
  const at = Timestamp.now();
  if (path.endsWith(`connections/${CONN}`)) return { members: ['alice', 'bob'], relation: 'namoro', confirmedBy: { alice: true, bob: true }, createdAt: at, updatedAt: at };
  if (path.includes('/usernames/')) return { uid: path.split('/').pop(), updatedAt: at };
  if (path.includes('/requests/')) return { from: 'alice', to: 'carol', createdAt: at };
  if (path.includes('/invites/')) return { from: 'alice', sealed: S, createdAt: at };
  if (path.includes('/bell/')) return { address: ADDRESS };
  if (path.includes('/bells/')) return { at };
  if (path.includes('/habitDays/')) return { sealed: S, v: 1, updatedAt: at, expireAt: Timestamp.fromMillis(Date.now() + (path.endsWith('2025-W01') ? -300 : 30) * 864e5) };
  const author = path.endsWith('doBob') || path.includes('/fotosACaminho/') ? 'bob' : 'alice';
  return { author, sealed: S, commit: H, createdAt: at };
}

const setups: Record<'juntas' | 'so-moodometro', RulesTestEnvironment> = {} as never;
const asAdmin = (env: RulesTestEnvironment, fn: (db: Firestore) => Promise<unknown>) =>
  env.withSecurityRulesDisabled(async (c) => void (await fn(c.firestore() as unknown as Firestore)));
async function existing(env: RulesTestEnvironment, paths: readonly string[]): Promise<string[]> {
  const out: string[] = [];
  await asAdmin(env, async (db) => {
    for (const p of paths) if ((await getDoc(doc(db, p))).exists()) out.push(p);
  });
  return out;
}

/** O Moodômetro da Alice: conexão com o Bob, chaves e um recado de uma conexão que já acabou (com a Carol). */
async function seedMoodometro(env: RulesTestEnvironment): Promise<void> {
  await asAdmin(env, async (db) => {
    const at = Timestamp.now();
    await publishKeys(db, ['alice', 'bob']);
    for (const uid of ['alice', 'bob']) {
      await setDoc(doc(db, 'users', uid), { name: uid });
      await setDoc(doc(db, 'usernames', uid), { uid, updatedAt: at });
    }
    await setDoc(doc(db, 'connections', CONN), { members: ['alice', 'bob'], relation: 'namoro', confirmedBy: { alice: true, bob: true }, createdAt: at, updatedAt: at });
    await setDoc(doc(db, 'connections', 'alice_carol', 'mural', 'orfao'), { author: 'alice', sealed: S, commit: H, createdAt: at });
  });
}
async function seedCirculo(env: RulesTestEnvironment): Promise<void> {
  await asAdmin(env, async (db) => {
    for (const p of [...ALICE_CIRCULO, ...BOB_CIRCULO]) await setDoc(doc(db, p), circuloDoc(p));
  });
}

function asAlice(env: RulesTestEnvironment): void {
  h.db = env.authenticatedContext('alice', { email: 'alice@usuarios.moodometro.app' }).firestore() as unknown as Firestore;
}

/** Abre o app como a Alice num aparelho novo (nada guardado). */
async function openNewDevice(env: RulesTestEnvironment): Promise<FirestoreBackend> {
  mem.clear();
  asAlice(env);
  b = new FirestoreBackend();
  await b.start(ALICE, await account('alice'));
  await vi.waitFor(() => expect(b!.people()[0]?.ready.name && b!.people()[0].security?.state).toBe('ok'), 5000);
  return b;
}

beforeAll(async () => {
  setups['so-moodometro'] = await initializeTestEnvironment({ projectId: 'demo-sem-circulo', firestore: { rules: readFileSync('firestore.rules', 'utf8') } });
  if (JUNTAS) setups.juntas = await initializeTestEnvironment({ projectId: 'demo-conta-unica', firestore: { rules: readFileSync(JUNTAS, 'utf8') } });
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => mem.get(k) ?? null,
    setItem: (k: string, v: string) => void mem.set(k, String(v)),
    removeItem: (k: string) => void mem.delete(k),
  });
});
afterAll(async () => {
  vi.unstubAllGlobals();
  for (const env of Object.values(setups)) await env.cleanup();
});
beforeEach(async () => {
  mem.clear();
  for (const env of Object.values(setups)) await env.clearFirestore();
});
afterEach(() => {
  b?.stop();
  b = undefined;
});

describe.skipIf(!JUNTAS)('conta única, com as regras juntas', () => {
  it('login num aparelho novo: some o recado da conexão que acabou, e os recados do Círculo ficam', async () => {
    const env = setups.juntas;
    await seedMoodometro(env);
    await seedCirculo(env);
    // Nome antigo (`mural`) dentro do Círculo: a busca por grupo do Moodômetro acha esse, e não pode apagar.
    const legado = C(`connections/${CONN}/mural/legado`);
    await asAdmin(env, (db) => setDoc(doc(db, legado), circuloDoc(legado)));
    await openNewDevice(env);
    // A conversão dos recados antigos terminou (a marca é dela) e apagou o órfão do Moodômetro.
    await vi.waitFor(() => expect(mem.get('mm.cifrado.alice')).toBe('true'), 8000);
    expect(await existing(env, ['connections/alice_carol/mural/orfao'])).toEqual([]);
    expect(await existing(env, [...ALICE_CIRCULO, ...BOB_CIRCULO, legado])).toEqual([...ALICE_CIRCULO, ...BOB_CIRCULO, legado]);
  });

  it('excluir a conta apaga também tudo da Alice no Círculo; o do Bob fica', async () => {
    const env = setups.juntas;
    await seedMoodometro(env);
    await seedCirculo(env);
    asAlice(env);
    b = new FirestoreBackend();
    await b.deleteMyData(ALICE);
    expect(await existing(env, ALICE_CIRCULO)).toEqual([]);
    expect(await existing(env, BOB_CIRCULO)).toEqual(BOB_CIRCULO);
    // O Moodômetro também saiu, e o Bob do Moodômetro ficou.
    expect(await existing(env, ['users/alice', 'usernames/alice', `connections/${CONN}`, 'connections/alice_carol/mural/orfao', 'users/bob'])).toEqual(['users/bob']);
  });

  // Círculo aberto em outra aba: ao ver a chave sumir, ele grava de novo. No Círculo novo (950cd88) só enquanto
  // publicKeys/{uid} existe; no antigo, sempre. Nos dois casos não pode sobrar chave.
  for (const circulo of ['novo', 'antigo'] as const) {
    it(`excluir com o Círculo (${circulo}) aberto em outra aba que regrava a chave: não sobra chave`, async () => {
      const env = setups.juntas;
      await seedCirculo(env);
      const key = C('users/alice/keys/bob');
      let rewrites = 0;
      const regrava = async (deleted: string[]) => {
        if (!deleted.includes(key) || rewrites > 0) return;
        await asAdmin(env, async (db) => {
          if (circulo === 'novo' && !(await getDoc(doc(db, C('publicKeys/alice')))).exists()) return;
          rewrites++;
          await setDoc(doc(db, key), circuloDoc(key));
        });
      };
      const sdk = { ...FS, writeBatch: (db: Firestore) => {
        const batch = FS.writeBatch(db);
        const deleted: string[] = [];
        return { delete: (ref: FS.DocumentReference) => { deleted.push(ref.path); batch.delete(ref); },
          commit: async () => { await batch.commit(); await regrava(deleted); } } as unknown as FS.WriteBatch;
      } } as typeof FS;
      asAlice(env);
      await deleteCirculoData(sdk, h.db as Firestore, 'alice', 'alice');
      expect(rewrites).toBe(circulo === 'novo' ? 0 : 1);
      expect(await existing(env, ALICE_CIRCULO)).toEqual([]);
      expect(await existing(env, BOB_CIRCULO)).toEqual(BOB_CIRCULO);
    });
  }

  it('quem nunca usou o Círculo exclui a conta sem erro', async () => {
    const env = setups.juntas;
    await seedMoodometro(env);
    asAlice(env);
    b = new FirestoreBackend();
    await b.deleteMyData(ALICE);
    expect(await existing(env, ['users/alice', 'usernames/alice', 'users/bob'])).toEqual(['users/bob']);
  });
});

describe('sem o bloco do Círculo nas regras (produção hoje)', () => {
  it('excluir a conta continua funcionando: apps/circulo é negado e a exclusão segue', async () => {
    const env = setups['so-moodometro'];
    await seedMoodometro(env);
    asAlice(env);
    b = new FirestoreBackend();
    await b.deleteMyData(ALICE);
    expect(await existing(env, ['users/alice', 'usernames/alice', `connections/${CONN}`, 'users/bob'])).toEqual(['users/bob']);
  });
});
