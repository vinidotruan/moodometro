/**
 * Cria (ou volta ao estado inicial) as contas demo.
 *
 *   npm run seed:emulators   emuladores locais (npm run emulators)
 *   npm run seed:staging     projeto de staging na nuvem
 *
 * Entra como cada conta demo e grava pelas mesmas regras do app: não usa chave de administrador,
 * então só consegue mexer no que é das próprias contas demo. Nunca roda no alpha.
 * Precisa do Node 22.18 ou mais novo (roda TypeScript direto).
 */
import { initializeApp } from 'firebase/app';
import { connectAuthEmulator, createUserWithEmailAndPassword, getAuth, signInWithEmailAndPassword, updateProfile } from 'firebase/auth';
import {
  addDoc, collection, collectionGroup, connectFirestoreEmulator, deleteDoc, doc, getDocs, getFirestore, query, serverTimestamp, setDoc,
  terminate, updateDoc, where, writeBatch, type DocumentReference, type Firestore,
} from 'firebase/firestore';
import { DEMO_PHOTO_CACHORRO } from '../src/app/core/backend/demo-photos.ts';
import { DEMO_ACCOUNTS, environment } from '../src/environments/environment.staging.ts';

const target = process.argv[2];
if (target !== 'emulators' && target !== 'staging') throw new Error('Use: seed-demo.mts emulators | staging');
const local = target === 'emulators';
const config = local ? { apiKey: 'demo', projectId: 'demo-moodometro' } : environment.firebase;
if (!config?.projectId) throw new Error('O staging ainda não tem projeto: preencha src/environments/environment.staging.ts.');
if (!local && !config.projectId.includes('staging')) throw new Error(`"${config.projectId}" não parece staging. Parei sem gravar nada.`);

interface Demo { uid: string; name: string; username: string; db: Firestore }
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
  await updateProfile(cred.user, { displayName: a.name });
  return { uid: cred.user.uid, name: a.name, username: a.username, db };
}

/** Apaga tudo que é da conta, inclusive conexões que alguém criou com ela durante os testes. */
async function clean(me: Demo): Promise<void> {
  const { db, uid } = me;
  const found = await Promise.all([
    getDocs(query(collectionGroup(db, 'mural'), where('author', '==', uid))),
    getDocs(query(collection(db, 'requests'), where('from', '==', uid))),
    getDocs(query(collection(db, 'requests'), where('to', '==', uid))),
    getDocs(query(collection(db, 'invites'), where('from', '==', uid))),
    getDocs(collection(db, 'users', uid, 'blocks')),
    getDocs(collection(db, 'users', uid, 'moodPhotos')),
  ]);
  for (const ref of found.flatMap((s) => s.docs.map((d) => d.ref as DocumentReference))) await deleteDoc(ref);
  for (const c of (await getDocs(query(collection(db, 'connections'), where('members', 'array-contains', uid)))).docs) {
    const batch = writeBatch(db);
    for (const sub of ['wants', 'intimate', 'facts']) for (const m of c.data()['members'] as string[]) batch.delete(doc(c.ref, sub, m));
    batch.delete(c.ref);
    await batch.commit();
  }
  await deleteDoc(doc(db, 'statuses', uid));
  await setDoc(doc(db, 'users', uid), { name: me.name, updatedAt: now() });
  await setDoc(doc(db, 'usernames', me.username), { uid, updatedAt: now() });
}

async function ask(from: Demo, to: Demo, relation: Relation): Promise<void> {
  await setDoc(doc(from.db, 'requests', pairId(from, to)), {
    from: from.uid, to: to.uid, fromName: from.name, fromUsername: from.username, toUsername: to.username, relation, createdAt: now(),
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
}

const share = (me: Demo, mood: string, note: string, viewers: Demo[], photo?: string) =>
  setDoc(doc(me.db, 'statuses', me.uid), {
    mood, note, topics: [], viewers: viewers.map((v) => v.uid), sharedAt: now(), ...(photo ? { photo } : {}),
  });

/** `changed` é o que vira novidade pro outro. */
const save = (me: Demo, other: Demo, sub: 'wants' | 'intimate' | 'facts', values: Record<string, number | string>, changed: string[] = []) =>
  setDoc(doc(me.db, 'connections', pairId(me, other), sub, me.uid), { values, changed, updatedAt: now() });

const post = (me: Demo, other: Demo, text: string, emoji?: string) =>
  addDoc(collection(me.db, 'connections', pairId(me, other), 'mural'), { author: me.uid, text, ...(emoji ? { emoji } : {}), createdAt: now() });

/** Recado entre amigos: mora em outra coleção, com a regra da amizade. */
const postFriend = (me: Demo, other: Demo, text: string, emoji?: string) =>
  addDoc(collection(me.db, 'connections', pairId(me, other), 'friendship', 'wall', 'mural'), { author: me.uid, text, ...(emoji ? { emoji } : {}), createdAt: now() });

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
await updateDoc(doc(ana.db, luck.path), { reaction: '💜' });
await postFriend(ana, mari, 'Consegui a vaga! Você foi a primeira a saber');
await share(ana, 'alegre', 'trabalho novo', [mari]);
const tea = await post(mari, dany, 'Comprei aquele chá que você gosta', '🍵');
await updateDoc(doc(dany.db, tea.path), { reaction: '🥰' });
await post(dany, mari, 'Boa sorte na reunião hoje. Vai dar tudo certo!', '🍀');
await setDoc(doc(dany.db, 'users', dany.uid, 'moodPhotos', 'carente'), { photo: DEMO_PHOTO_CACHORRO, updatedAt: now() });
await share(dany, 'carente', 'nós dois', [mari], DEMO_PHOTO_CACHORRO);
await share(mari, 'animado', 'a viagem', [dany, ana]);

await Promise.all(all.map((d) => terminate(d.db)));
console.log(`Pronto em ${config.projectId}: ${all.map((d) => `@${d.username}`).join(', ')}`);
process.exit(0);
