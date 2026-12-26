/** Regras dos olhinhos (firestore.rules): `connections/{a_b}/peek/{uid}`, um aviso cifrado por pessoa, sem update. */
import { assertFails, assertSucceeds, initializeTestEnvironment, RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { readFileSync } from 'node:fs';
import { collection, deleteDoc, doc, Firestore, getDoc, getDocs, serverTimestamp, setDoc, Timestamp, updateDoc, writeBatch } from 'firebase/firestore';
import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest';

const AB = 'alice_bob';
const SEALED = `v1.kid123.${'A'.repeat(140)}`;
const OTHER_SEALED = `v1.kid123.${'B'.repeat(140)}`;

let env: RulesTestEnvironment;
const as = (uid: string) => env.authenticatedContext(uid).firestore() as unknown as Firestore;
const anon = () => env.unauthenticatedContext().firestore() as unknown as Firestore;
const admin = (fn: (db: Firestore) => Promise<unknown>) => env.withSecurityRulesDisabled(async (c) => void (await fn(c.firestore() as unknown as Firestore)));
const peek = (db: Firestore, uid: string) => doc(db, 'connections', AB, 'peek', uid);
const conn = (relation: string, confirmedBy: Record<string, boolean>) => admin((db) => setDoc(doc(db, 'connections', AB), {
  members: ['alice', 'bob'], relation, confirmedBy, createdAt: Timestamp.now(), updatedAt: Timestamp.now(),
}));

beforeAll(async () => {
  env = await initializeTestEnvironment({ projectId: 'moodometro-olhinhos-test', firestore: { rules: readFileSync('firestore.rules', 'utf8') } });
});
afterAll(() => env.cleanup());
beforeEach(async () => {
  await env.clearFirestore();
  await conn('namoro', { alice: true, bob: true });
  await admin((db) => setDoc(doc(db, 'connections', AB, 'peek', 'bob'), { sealed: SEALED }));
});

describe('olhinhos: ler', () => {
  it('os dois leem e listam no namoro aberto; mais ninguém', async () => {
    await assertSucceeds(getDoc(peek(as('alice'), 'bob')));
    await assertSucceeds(getDoc(peek(as('bob'), 'bob')));
    await assertSucceeds(getDocs(collection(as('alice'), 'connections', AB, 'peek')));
    await assertFails(getDoc(peek(as('eve'), 'bob')));
    await assertFails(getDocs(collection(as('eve'), 'connections', AB, 'peek')));
    await assertFails(getDoc(peek(anon(), 'bob')));
  });

  it('namoro fechado ou amizade: só o dono lê o seu', async () => {
    await conn('namoro', { bob: true });
    await assertFails(getDoc(peek(as('alice'), 'bob')));
    await assertSucceeds(getDoc(peek(as('bob'), 'bob')));
    await conn('amizade', { alice: true, bob: true });
    await assertFails(getDoc(peek(as('alice'), 'bob')));
  });
});

describe('olhinhos: criar', () => {
  it('cada um cria só o seu, só cifrado e pequeno', async () => {
    await assertSucceeds(setDoc(peek(as('alice'), 'alice'), { sealed: SEALED }));
    await env.clearFirestore();
    await conn('namoro', { alice: true, bob: true });
    await assertFails(setDoc(peek(as('alice'), 'bob'), { sealed: SEALED }));
    await assertFails(setDoc(peek(as('eve'), 'eve'), { sealed: SEALED }));
    await assertFails(setDoc(peek(anon(), 'alice'), { sealed: SEALED }));
  });

  it('nada aberto: sem contador, sem hora, sem texto fora da cifra', async () => {
    await assertFails(setDoc(peek(as('alice'), 'alice'), { sealed: SEALED, n: 11 }));
    await assertFails(setDoc(peek(as('alice'), 'alice'), { sealed: SEALED, updatedAt: serverTimestamp() }));
    await assertFails(setDoc(peek(as('alice'), 'alice'), { sealed: 'abriu 11 vezes' }));
    await assertFails(setDoc(peek(as('alice'), 'alice'), { sealed: `v1.kid123.${'A'.repeat(300)}` }));
    await assertFails(setDoc(peek(as('alice'), 'alice'), { n: 11 }));
    await assertFails(setDoc(peek(as('alice'), 'alice'), {}));
  });

  it('só no namoro confirmado pelos dois', async () => {
    await conn('namoro', { alice: true });
    await assertFails(setDoc(peek(as('alice'), 'alice'), { sealed: SEALED }));
    await conn('amizade', { alice: true, bob: true });
    await assertFails(setDoc(peek(as('alice'), 'alice'), { sealed: SEALED }));
  });

  it('sem update: regravar o que existe falha, apagar e criar de novo passa', async () => {
    await assertFails(setDoc(peek(as('bob'), 'bob'), { sealed: OTHER_SEALED }));
    await assertFails(updateDoc(peek(as('bob'), 'bob'), { sealed: OTHER_SEALED }));
    await assertSucceeds(deleteDoc(peek(as('bob'), 'bob')));
    await assertSucceeds(setDoc(peek(as('bob'), 'bob'), { sealed: OTHER_SEALED }));
  });
});

describe('olhinhos: apagar', () => {
  it('o dono apaga o seu; a outra pessoa não apaga com o namoro aberto', async () => {
    await assertFails(deleteDoc(peek(as('alice'), 'bob')));
    await assertFails(deleteDoc(peek(as('eve'), 'bob')));
    await assertSucceeds(deleteDoc(peek(as('bob'), 'bob')));
  });

  it('quem desfaz a conexão ou vira amizade limpa o dos dois, no mesmo batch', async () => {
    const db = as('alice');
    const undo = writeBatch(db);
    undo.delete(peek(db, 'bob'));
    undo.delete(doc(db, 'connections', AB));
    await assertSucceeds(undo.commit());

    await conn('namoro', { alice: true, bob: true });
    await admin((d) => setDoc(doc(d, 'connections', AB, 'peek', 'bob'), { sealed: SEALED }));
    const friend = writeBatch(db);
    friend.delete(peek(db, 'bob'));
    friend.update(doc(db, 'connections', AB), { relation: 'amizade', confirmedBy: { alice: true }, updatedAt: serverTimestamp() });
    await assertSucceeds(friend.commit());
  });
});
