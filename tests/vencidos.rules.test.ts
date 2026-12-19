/**
 * Limpeza dos desenhos e fotos a caminho vencidos (`expireAt`) sem o plano pago (sem TTL): o app de um dos dois apaga.
 * alice_bob namoro confirmado; alice_carol amizade confirmada; alice_dan namoro só a alice confirmou; eve estranha.
 */
import { assertFails, assertSucceeds, initializeTestEnvironment, RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { readFileSync } from 'node:fs';
import { collection, CollectionReference, deleteDoc, doc, Firestore, getDocs, limit, query, serverTimestamp, setDoc, Timestamp, where, writeBatch } from 'firebase/firestore';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

const AB = 'alice_bob';
const AC = 'alice_carol';
const AD = 'alice_dan';
const S = `v1.AAAAAAAA.${'A'.repeat(200)}`;
const H = 'h'.repeat(43);
const days = (n: number) => Timestamp.fromMillis(Date.now() + n * 864e5);
const PIC = (n: number) => `${'p'.repeat(21)}${n}`;

let env: RulesTestEnvironment;
const as = (uid: string) => env.authenticatedContext(uid).firestore() as unknown as Firestore;
const admin = (fn: (db: Firestore) => Promise<unknown>) =>
  env.withSecurityRulesDisabled(async (c) => void (await fn(c.firestore() as unknown as Firestore)));
const couple = (db: Firestore, conn = AB) => collection(db, 'connections', conn, 'mural');
const friend = (db: Firestore, conn = AC) => collection(db, 'connections', conn, 'friendship', 'wall', 'mural');
const passing = (db: Firestore, conn = AB) => collection(db, 'connections', conn, 'passing');
/** A mesma busca do app: vencido há mais de 1 dia, até 200. */
const expired = (col: CollectionReference) => query(col, where('expireAt', '<', days(-1)), limit(200));

beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: 'demo-vencidos',
    firestore: { rules: readFileSync('firestore.rules', 'utf8') },
  });
});
afterAll(() => env.cleanup());
beforeEach(async () => {
  await env.clearFirestore();
  await admin(async (db) => {
    const now = Timestamp.now();
    const conns = [
      [AB, ['alice', 'bob'], 'namoro', { alice: true, bob: true }],
      [AC, ['alice', 'carol'], 'amizade', { alice: true, carol: true }],
      [AD, ['alice', 'dan'], 'namoro', { alice: true }],
    ] as const;
    for (const [id, members, relation, confirmedBy] of conns)
      await setDoc(doc(db, 'connections', id), { members, relation, confirmedBy, inviteCode: 'x', createdAt: now, updatedAt: now });
    const note = (author: string, old: boolean, drawing = true) => ({
      author, sealed: S, commit: H, createdAt: old ? days(-40) : now, ...(drawing ? { expireAt: old ? days(-9.5) : days(30.5) } : {}),
    });
    for (const [col, a, b] of [[couple(db), 'bob', 'alice'], [friend(db), 'alice', 'carol'], [couple(db, AD), 'alice', 'dan']] as const) {
      await setDoc(doc(col, 'velho'), note(a, true));
      await setDoc(doc(col, 'novo'), note(a, false));
      await setDoc(doc(col, 'texto-velho'), note(a, true, false));
      await setDoc(doc(col, 'velho-de-' + b), note(b, true));
    }
    for (const [n, author, old] of [[1, 'alice', true], [2, 'bob', true], [3, 'alice', false]] as const)
      await setDoc(doc(passing(db), PIC(n)), { author, sealed: S, createdAt: old ? days(-10) : now, expireAt: old ? days(-2.5) : days(7.5) });
  });
});

describe('achar os vencidos', () => {
  it('no mural do casal aberto, alice acha os desenhos vencidos dos dois, sem texto nem desenho novo', async () => {
    const snap = await assertSucceeds(getDocs(expired(couple(as('alice')))));
    expect(snap.docs.map((d) => d.id).sort()).toEqual(['velho', 'velho-de-alice']);
  });
  it('no mural da amizade, carol acha os vencidos dos dois', async () => {
    const snap = await assertSucceeds(getDocs(expired(friend(as('carol')))));
    expect(snap.docs.map((d) => d.id).sort()).toEqual(['velho', 'velho-de-carol']);
  });
  it('fotos a caminho: bob acha as vencidas dos dois', async () => {
    const snap = await assertSucceeds(getDocs(expired(passing(as('bob')))));
    expect(snap.docs.map((d) => d.id).sort()).toEqual([PIC(1), PIC(2)]);
  });
  it('mural do casal fechado (só a alice confirmou): a busca é recusada, e o app nem tenta', async () => {
    await assertFails(getDocs(expired(couple(as('alice'), AD))));
    await assertFails(getDocs(expired(couple(as('dan'), AD))));
  });
  it('quem não é da conexão não acha nada', async () => {
    for (const who of ['carol', 'eve']) {
      await assertFails(getDocs(expired(couple(as(who)))));
      await assertFails(getDocs(expired(passing(as(who)))));
    }
    await assertFails(getDocs(expired(friend(as('bob')))));
  });
});

describe('apagar os vencidos', () => {
  it('alice apaga o desenho vencido do bob, mas não o novo', async () => {
    await assertSucceeds(deleteDoc(doc(couple(as('alice')), 'velho')));
    await assertFails(deleteDoc(doc(couple(as('alice')), 'novo')));
  });
  it('carol apaga o desenho vencido da alice no mural da amizade, mas não o novo', async () => {
    await assertSucceeds(deleteDoc(doc(friend(as('carol')), 'velho')));
    await assertFails(deleteDoc(doc(friend(as('carol')), 'novo')));
  });
  it('o app apaga tudo o que a busca achou num batch só', async () => {
    for (const [who, col] of [['alice', couple], ['carol', friend], ['bob', passing]] as const) {
      const db = as(who);
      const snap = await getDocs(expired(col(db)));
      const batch = writeBatch(db);
      snap.docs.forEach((d) => batch.delete(d.ref));
      await assertSucceeds(batch.commit());
    }
    await admin(async (db) => {
      expect((await getDocs(couple(db))).docs.map((d) => d.id).sort()).toEqual(['novo', 'texto-velho']);
      expect((await getDocs(friend(db))).docs.map((d) => d.id).sort()).toEqual(['novo', 'texto-velho']);
      expect((await getDocs(passing(db))).docs.map((d) => d.id)).toEqual([PIC(3)]);
    });
  });
  it('mural do casal fechado: dan não apaga o vencido da alice; a alice apaga o dela', async () => {
    await assertFails(deleteDoc(doc(couple(as('dan'), AD), 'velho')));
    await assertSucceeds(deleteDoc(doc(couple(as('alice'), AD), 'velho')));
  });
  it('carol e eve não apagam o vencido de alice_bob', async () => {
    for (const who of ['carol', 'eve']) {
      await assertFails(deleteDoc(doc(couple(as(who)), 'velho')));
      await assertFails(deleteDoc(doc(passing(as(who)), PIC(2))));
    }
  });
  it('ninguém grava desenho ou foto já vencida pra outro apagar', async () => {
    await assertFails(setDoc(doc(couple(as('alice')), 'ja-vencido'), { author: 'alice', sealed: S, commit: H, createdAt: serverTimestamp(), expireAt: days(-1) }));
    await assertFails(setDoc(doc(passing(as('alice')), PIC(9)), { author: 'alice', sealed: S, createdAt: serverTimestamp(), expireAt: days(-1) }));
  });
});
