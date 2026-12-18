/**
 * Cria (ou volta ao estado inicial) as contas demo.
 *
 *   npm run seed:emulators   emuladores locais (npm run emulators)
 *   npm run seed:staging     projeto de staging na nuvem
 *
 * Entra como cada conta demo e grava pelas mesmas regras do app: não usa chave de administrador,
 * então só consegue mexer no que é das próprias contas demo. Nunca roda no alpha.
 * Tudo vai cifrado, com a mesma biblioteca do app. O código de recuperação das contas demo é fixo.
 * Precisa do Node 22.18 ou mais novo (roda TypeScript direto).
 */
import { initializeApp } from 'firebase/app';
import { connectAuthEmulator, createUserWithEmailAndPassword, getAuth, signInWithEmailAndPassword } from 'firebase/auth';
import {
  collection, collectionGroup, connectFirestoreEmulator, deleteDoc, doc, getDoc, getDocs, getFirestore, query, serverTimestamp, setDoc,
  terminate, updateDoc, where, writeBatch, type DocumentReference, type Firestore,
} from 'firebase/firestore';
import {
  exportPublicKey, hiddenId, lockIdentity, newIdentity, Pair, photoHash, ready, sealMine, unlockIdentity, type Identity, type PairKind,
} from '../src/app/core/e2e/e2e.ts';
import { DEMO_PHOTO_CACHORRO } from '../src/app/core/backend/demo-photos.ts';
import { DEMO_ACCOUNTS, environment } from '../src/environments/environment.staging.ts';

const target = process.argv[2];
if (target !== 'emulators' && target !== 'staging') throw new Error('Use: seed-demo.mts emulators | staging');
const local = target === 'emulators';
const config = local ? { apiKey: 'demo', projectId: 'demo-moodometro' } : environment.firebase;
if (!config?.projectId) throw new Error('O staging ainda não tem projeto: preencha src/environments/environment.staging.ts.');
if (!local && !config.projectId.includes('staging')) throw new Error(`"${config.projectId}" não parece staging. Parei sem gravar nada.`);

interface Demo { uid: string; name: string; username: string; db: Firestore; id: Identity }
type Relation = 'namoro' | 'amizade';

const pairId = (a: Demo, b: Demo) => (a.uid < b.uid ? `${a.uid}_${b.uid}` : `${b.uid}_${a.uid}`);
const now = serverTimestamp;

async function enter(a: (typeof DEMO_ACCOUNTS)[number]): Promise<Demo> {
  const app = initializeApp(config!, a.username);
  const auth = getAuth(app);
  const db = getFirestore(app);
  if (local) {
    connectAuthEmulator(auth, 'http://localhost:9099', { disableWarnings: true });
    connectFirestoreEmulator(db, 'localhost', 8080);
  }
  const email = `${a.username}@usuarios.moodometro.app`;
  // Tenta criar primeiro: se já existe, entra.
  const cred = await createUserWithEmailAndPassword(auth, email, a.password).catch((e) => {
    if (e.code === 'auth/email-already-in-use') return signInWithEmailAndPassword(auth, email, a.password);
    throw e;
  });
  const { uid } = cred.user;
  const locked = (await getDoc(doc(db, 'lockedKeys', uid))).data()?.['locked'] as string | undefined;
  let id = newIdentity(uid);
  try {
    // A mesma chave de antes: quem já entrou nesta conta em algum aparelho continua entrando.
    if (locked) id = unlockIdentity(uid, locked, a.code);
  } catch {
    console.warn(`@${a.username}: alguém trocou o código. Criei outra chave.`);
  }
  await setDoc(doc(db, 'lockedKeys', uid), { locked: lockIdentity(id, a.code), updatedAt: now() });
  await setDoc(doc(db, 'publicKeys', uid), { key: exportPublicKey(id), updatedAt: now() });
  return { uid, name: a.name, username: a.username, db, id };
}

/** Apaga tudo que é da conta, inclusive conexões que alguém criou com ela durante os testes. */
async function clean(me: Demo): Promise<void> {
  const { db, uid } = me;
  const found = await Promise.all([
    ...['mural', 'passing', 'asks'].map((name) => getDocs(query(collectionGroup(db, name), where('author', '==', uid)))),
    getDocs(query(collection(db, 'requests'), where('from', '==', uid))),
    getDocs(query(collection(db, 'requests'), where('to', '==', uid))),
    getDocs(query(collection(db, 'invites'), where('from', '==', uid))),
    getDocs(collection(db, 'users', uid, 'blocks')),
    getDocs(collection(db, 'users', uid, 'moodPhotos')),
    getDocs(collection(db, 'users', uid, 'keys')),
  ]);
  for (const ref of found.flatMap((s) => s.docs.map((d) => d.ref as DocumentReference))) await deleteDoc(ref);
  for (const c of (await getDocs(query(collection(db, 'connections'), where('members', 'array-contains', uid)))).docs) {
    const batch = writeBatch(db);
    for (const sub of ['names', 'mood', 'wants', 'intimate', 'facts']) for (const m of c.data()['members'] as string[]) batch.delete(doc(c.ref, sub, m));
    batch.delete(c.ref);
    await batch.commit();
  }
  await deleteDoc(doc(db, 'statuses', uid));
  await setDoc(doc(db, 'users', uid), { sealed: sealMine(me.id, 'profile', `users/${uid}`, { name: me.name, labels: {} }), updatedAt: now() });
  await setDoc(doc(db, 'usernames', me.username), { uid, updatedAt: now() });
}

/** Cifra como o app faz: só `me` e `other` abrem. */
const between = (me: Demo, other: Demo) => new Pair(me.id, other.uid, other.id.publicKey);
const sealFor = (me: Demo, other: Demo, kind: PairKind, path: string, value: unknown) => between(me, other).seal(kind, path, value);

async function ask(from: Demo, to: Demo, relation: Relation): Promise<void> {
  const path = `requests/${pairId(from, to)}`;
  await setDoc(doc(from.db, path), {
    from: from.uid, to: to.uid, fromName: `@${from.username}`, sealed: sealFor(from, to, 'name', path, from.name), fromUsername: from.username, toUsername: to.username, relation, createdAt: now(),
  });
}

async function connect(from: Demo, to: Demo, relation: Relation): Promise<void> {
  await ask(from, to, relation);
  const batch = writeBatch(to.db);
  batch.set(doc(to.db, 'connections', pairId(from, to)), {
    members: [from.uid, to.uid], relation, confirmedBy: { [from.uid]: true, [to.uid]: true }, createdAt: now(), updatedAt: now(),
  });
  batch.delete(doc(to.db, 'requests', pairId(from, to)));
  await batch.commit();
  for (const [me, other] of [[from, to], [to, from]]) {
    const path = `connections/${pairId(from, to)}/names/${me.uid}`;
    await setDoc(doc(me.db, path), { sealed: sealFor(me, other, 'name', path, me.name), updatedAt: now() });
  }
}

/**
 * Uma cópia pra cada pessoa escolhida, e o meu registro. A foto só passa pelo banco: o primeiro aparelho de quem recebe guarda,
 * e ela sai de lá. Por isso aparece só nele, e some de vez se ninguém entrar em 7 dias: aí é rodar este script de novo.
 */
async function share(me: Demo, mood: string, note: string, viewers: Demo[], photo?: string): Promise<void> {
  const batch = writeBatch(me.db);
  const uids = viewers.map((v) => v.uid);
  const pic = photo && photoHash(photo);
  const path = `statuses/${me.uid}`;
  batch.set(doc(me.db, path), { sealed: sealMine(me.id, 'status', path, { mood, note, topics: [], viewers: uids, sent: uids, ...(pic ? { pic } : {}) }), sharedAt: now() });
  for (const v of viewers) {
    const copy = `connections/${pairId(me, v)}/mood/${me.uid}`;
    batch.set(doc(me.db, copy), { ...between(me, v).sealReportable('mood', copy, { mood, note, topics: [], ...(pic ? { pic } : {}) }), sharedAt: now() });
    if (!photo) continue;
    const passing = `connections/${pairId(me, v)}/passing/${hiddenId(me.id, 'keptPhoto', `passa/${pairId(me, v)}/${pic}`)}`;
    batch.set(doc(me.db, passing), { author: me.uid, sealed: sealFor(me, v, 'photo', passing, { photo }), createdAt: now() });
  }
  await batch.commit();
}

/** `changed` é o que vira novidade pro outro. */
async function save(me: Demo, other: Demo, part: 'wants' | 'intimate' | 'facts', values: Record<string, number | string>, changed: string[] = []) {
  const path = `connections/${pairId(me, other)}/${part}/${me.uid}`;
  await setDoc(doc(me.db, path), { sealed: sealFor(me, other, part, path, { values, changed }), updatedAt: now() });
}

async function post(me: Demo, other: Demo, text: string, emoji?: string): Promise<DocumentReference> {
  const ref = doc(collection(me.db, 'connections', pairId(me, other), 'mural'));
  await setDoc(ref, { author: me.uid, ...between(me, other).sealReportable('mural', ref.path, { text, ...(emoji ? { emoji } : {}) }), createdAt: now() });
  return ref;
}

/** Recado entre amigos: mora em outra coleção, com a regra da amizade, e vai cifrado igual ao do namoro. */
async function postFriend(me: Demo, other: Demo, text: string, emoji?: string): Promise<DocumentReference> {
  const ref = doc(collection(me.db, 'connections', pairId(me, other), 'friendship', 'wall', 'mural'));
  await setDoc(ref, { author: me.uid, ...between(me, other).sealReportable('mural', ref.path, { text, ...(emoji ? { emoji } : {}) }), createdAt: now() });
  return ref;
}

/** Reação cifrada: presa ao recado e ao lacre dele. */
const react = async (me: Demo, other: Demo, ref: DocumentReference, emoji: string) =>
  updateDoc(doc(me.db, ref.path), { reaction: sealFor(me, other, 'reaction', `${ref.path}#reaction/${(await getDoc(ref)).data()!['commit']}`, emoji) });

await ready();
const all: Demo[] = [];
for (const a of DEMO_ACCOUNTS) all.push(await enter(a));
for (const d of all) await clean(d);
const who = (u: string) => all.find((d) => d.username === u)!;
const [mari, dany, ana, pedro, caio] = ['mari.demo', 'dany.demo', 'ana.demo', 'pedro.demo', 'caio.demo'].map(who);

await connect(dany, mari, 'namoro');
await connect(ana, mari, 'amizade');
await connect(pedro, mari, 'amizade');
await ask(caio, mari, 'amizade');

await save(dany, mari, 'wants', { carinho: 90, atencao: 75, comida: 50 });
await save(dany, mari, 'intimate', { sexo: 60, intensidade: 35 });
await save(mari, dany, 'wants', { carinho: 70, atencao: 50, comida: 50 });
await save(ana, mari, 'wants', { carinho: 40, conversa: 85, presente: 30, role: 80 }, ['conversa', 'role']);
await save(dany, mari, 'facts', { cor: 'Verde-água', serie: 'Dark', doce: 'Brigadeiro de colher' }, ['serie']);
await save(mari, dany, 'facts', { cor: 'Lilás' });

// Na ordem em que aconteceram: a hora é sempre a do servidor.
await share(pedro, 'cansado', '', [mari]);
await post(dany, mari, 'Saudade de você');
const luck = await postFriend(mari, ana, 'Torcendo muito por você hoje', '🍀');
await react(ana, mari, luck, '💜');
await postFriend(ana, mari, 'Consegui a vaga! Você foi a primeira a saber');
await share(ana, 'alegre', 'trabalho novo', [mari]);
const tea = await post(mari, dany, 'Comprei aquele chá que você gosta', '🍵');
await react(dany, mari, tea, '🥰');
await post(dany, mari, 'Boa sorte na reunião hoje. Vai dar tudo certo!', '🍀');
const photoPath = `users/${dany.uid}/moodPhotos/${hiddenId(dany.id, 'moodPhoto', 'carente')}`;
await setDoc(doc(dany.db, photoPath), { sealed: sealMine(dany.id, 'moodPhoto', photoPath, { mood: 'carente', pic: photoHash(DEMO_PHOTO_CACHORRO) }), updatedAt: now() });
await share(dany, 'carente', 'nós dois', [mari], DEMO_PHOTO_CACHORRO);
await share(mari, 'animado', 'a viagem', [dany, ana]);

await Promise.all(all.map((d) => terminate(d.db)));
console.log(`Pronto em ${config.projectId}: ${all.map((d) => `@${d.username}`).join(', ')}`);
process.exit(0);
