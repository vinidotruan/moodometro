/**
 * Testes das regras do Firestore (firestore.rules).
 * Rodam contra o emulador:  npm run test:rules
 *
 * Personagens: alice e bob namoram; carol é amiga da alice; eve é estranha.
 */
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  RulesTestEnvironment,
} from '@firebase/rules-unit-testing';
import { readFileSync } from 'node:fs';
import {
  deleteDoc,
  deleteField,
  doc,
  Firestore,
  getDoc,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  writeBatch,
  collection,
  collectionGroup,
  query,
  where,
  getDocs,
  addDoc,
  orderBy,
  limit,
} from 'firebase/firestore';
import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest';

const pairId = (a: string, b: string) => (a < b ? `${a}_${b}` : `${b}_${a}`);
const AB = pairId('alice', 'bob');
const AC = pairId('alice', 'carol');
const CODE = 'abcdefghijkmnpqrstuvw'; // 21 chars
const inAWeek = () => Timestamp.fromMillis(Date.now() + 6 * 24 * 3600 * 1000);

const jpeg = (chars: number) => 'data:image/jpeg;base64,' + 'A'.repeat(chars - 23);

let env: RulesTestEnvironment;
const as = (uid: string): Firestore =>
  env.authenticatedContext(uid, { email: `${uid}@usuarios.moodometro.app` }).firestore() as unknown as Firestore;
const anon = (): Firestore => env.unauthenticatedContext().firestore() as unknown as Firestore;

/** Estado base, gravado sem regras. */
async function seed(extra?: (db: Firestore) => Promise<void>) {
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore() as unknown as Firestore;
    for (const [uid, name] of [['alice', 'Alice'], ['bob', 'Bob'], ['carol', 'Carol'], ['eve', 'Eve']]) {
      await setDoc(doc(db, 'users', uid), { name });
      await setDoc(doc(db, 'usernames', uid), { uid, updatedAt: Timestamp.now() });
    }
    await setDoc(doc(db, 'connections', AB), {
      members: ['alice', 'bob'], relation: 'namoro', confirmedBy: { alice: true, bob: true },
      inviteCode: 'x', createdAt: Timestamp.now(), updatedAt: Timestamp.now(),
    });
    await setDoc(doc(db, 'connections', AC), {
      members: ['alice', 'carol'], relation: 'amizade', confirmedBy: { alice: true, carol: true },
      inviteCode: 'y', createdAt: Timestamp.now(), updatedAt: Timestamp.now(),
    });
    await setDoc(doc(db, 'statuses', 'alice'), {
      mood: 'alegre', note: 'oi', topics: [], viewers: ['bob'], sharedAt: Timestamp.now(),
    });
    await setDoc(doc(db, 'connections', AB, 'intimate', 'bob'), { values: { sexo: 70 }, updatedAt: Timestamp.now() });
    await setDoc(doc(db, 'connections', AB, 'wants', 'bob'), { values: { carinho: 80 }, updatedAt: Timestamp.now() });
    if (extra) await extra(db);
  });
}

beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: 'moodometro-rules-test',
    firestore: { rules: readFileSync('firestore.rules', 'utf8') },
  });
});
afterAll(() => env.cleanup());
beforeEach(async () => {
  await env.clearFirestore();
  await seed();
});

// ------------------------------------------------------------------
describe('users', () => {
  it('lê o próprio perfil e o de quem está conectado', async () => {
    await assertSucceeds(getDoc(doc(as('alice'), 'users', 'alice')));
    await assertSucceeds(getDoc(doc(as('alice'), 'users', 'bob')));
  });
  it('não lê perfil de estranho nem sem login', async () => {
    await assertFails(getDoc(doc(as('eve'), 'users', 'alice')));
    await assertFails(getDoc(doc(anon(), 'users', 'alice')));
  });
  it('só escreve o próprio, com chaves permitidas', async () => {
    await assertSucceeds(setDoc(doc(as('alice'), 'users', 'alice'), { name: 'Alice', moodLabels: { choroso: 'Chorão' } }));
    await assertFails(setDoc(doc(as('eve'), 'users', 'alice'), { name: 'hack' }));
    await assertFails(setDoc(doc(as('alice'), 'users', 'alice'), { name: 'Alice', admin: true }));
    await assertFails(setDoc(doc(as('alice'), 'users', 'alice'), { name: '' }));
    await assertFails(setDoc(doc(as('alice'), 'users', 'alice'), { name: 'A', moodLabels: { feliz: 'x' } }));
  });
});

// ------------------------------------------------------------------
describe('fotos de humor', () => {
  const ref = (who: string, owner: string, mood = 'carente') => doc(as(who), 'users', owner, 'moodPhotos', mood);
  const photo = (p: unknown = jpeg(2000)) => ({ photo: p, updatedAt: serverTimestamp() });

  it('só o dono lê, lista, grava e apaga; nem quem vê o humor lê daqui', async () => {
    await assertSucceeds(setDoc(ref('alice', 'alice'), photo()));
    await assertSucceeds(getDoc(ref('alice', 'alice')));
    await assertSucceeds(getDocs(collection(as('alice'), 'users', 'alice', 'moodPhotos')));
    for (const who of ['bob', 'carol', 'eve']) {
      await assertFails(getDoc(ref(who, 'alice')));
      await assertFails(getDoc(ref(who, 'alice', 'alegre'))); // nem descobre que não existe
      await assertFails(getDocs(collection(as(who), 'users', 'alice', 'moodPhotos')));
      await assertFails(setDoc(ref(who, 'alice'), photo()));
      await assertFails(deleteDoc(ref(who, 'alice')));
    }
    await assertSucceeds(deleteDoc(ref('alice', 'alice')));
  });
  it('só nos 6 humores padrão, só JPEG pequeno e com a hora do servidor', async () => {
    await assertFails(setDoc(ref('alice', 'alice', 'c-novo'), photo()));
    for (const p of [jpeg(32001), 'data:image/png;base64,AAAA', 'https://exemplo.com/foto.jpg', 123, '']) await assertFails(setDoc(ref('alice', 'alice'), photo(p)));
    await assertFails(setDoc(ref('alice', 'alice'), { ...photo(), extra: 1 }));
    await assertFails(setDoc(ref('alice', 'alice'), { photo: jpeg(2000) }));
    await assertFails(setDoc(ref('alice', 'alice'), { photo: jpeg(2000), updatedAt: Timestamp.fromMillis(0) }));
  });
});

// ------------------------------------------------------------------
describe('statuses', () => {
  it('viewer conectado lê; quem não é viewer não lê', async () => {
    await assertSucceeds(getDoc(doc(as('bob'), 'statuses', 'alice')));
    await assertFails(getDoc(doc(as('carol'), 'statuses', 'alice'))); // conectada, mas não é viewer
    await assertFails(getDoc(doc(as('eve'), 'statuses', 'alice')));
  });
  it('perde acesso ao desfazer a conexão, mesmo continuando em viewers', async () => {
    await assertSucceeds(deleteDoc(doc(as('bob'), 'connections', AB)));
    await assertFails(getDoc(doc(as('bob'), 'statuses', 'alice')));
  });
  it('status que ainda não existe pode ser lido (vazio)', async () => {
    await assertSucceeds(getDoc(doc(as('alice'), 'statuses', 'carol')));
  });
  it('listar status é proibido', async () => {
    await assertFails(getDocs(query(collection(as('bob'), 'statuses'), where('viewers', 'array-contains', 'bob'))));
  });
  it('compartilhar exige hora do servidor e campos válidos', async () => {
    const ok = { mood: 'carente', note: 'oi', topics: ['Nós dois'], viewers: ['alice'], sharedAt: serverTimestamp() };
    await assertSucceeds(setDoc(doc(as('bob'), 'statuses', 'bob'), ok));
    await assertFails(setDoc(doc(as('bob'), 'statuses', 'bob'), { ...ok, sharedAt: Timestamp.fromMillis(0) }));
    await assertFails(setDoc(doc(as('bob'), 'statuses', 'bob'), { ...ok, mood: 'feliz' }));
    await assertFails(setDoc(doc(as('bob'), 'statuses', 'bob'), { ...ok, viewers: ['bob'] }));
    await assertFails(setDoc(doc(as('bob'), 'statuses', 'bob'), { ...ok, note: 'x'.repeat(281) }));
    await assertFails(setDoc(doc(as('eve'), 'statuses', 'bob'), ok));
  });
  it('foto do humor: JPEG pequeno, trocada ou tirada sem mudar a hora', async () => {
    const ref = doc(as('alice'), 'statuses', 'alice');
    await assertSucceeds(updateDoc(ref, { photo: jpeg(32000) }));
    await assertSucceeds(updateDoc(ref, { photo: deleteField() }));
    for (const photo of [jpeg(32001), 'data:image/png;base64,AAAA', 'https://exemplo.com/foto.jpg', 'data:image/jpeg;base64,AA"><script>', 123]) {
      await assertFails(updateDoc(ref, { photo }));
    }
    await assertFails(updateDoc(doc(as('bob'), 'statuses', 'alice'), { photo: jpeg(2000) }));
  });
  it('dá pra tirar alguém de viewers sem mudar a hora', async () => {
    await assertSucceeds(updateDoc(doc(as('alice'), 'statuses', 'alice'), { viewers: [] }));
  });
});

// ------------------------------------------------------------------
describe('foto de perfil', () => {
  const ref = (who: string, owner = 'alice') => doc(as(who), 'users', owner, 'moodPhotos', 'perfil');
  const photo = (p: unknown = jpeg(2000)) => ({ photo: p, updatedAt: serverTimestamp() });

  it('quem está conectado vê, estranho não; só o dono troca e tira', async () => {
    await assertSucceeds(setDoc(ref('alice'), photo()));
    for (const who of ['alice', 'bob', 'carol']) await assertSucceeds(getDoc(ref(who)));
    await assertFails(getDoc(ref('eve')));
    await assertFails(getDoc(ref('eve', 'bob'))); // nem descobre que não existe
    await assertFails(getDoc(doc(anon(), 'users', 'alice', 'moodPhotos', 'perfil')));
    for (const who of ['bob', 'eve']) {
      await assertFails(setDoc(ref(who), photo()));
      await assertFails(deleteDoc(ref(who)));
    }
    await assertFails(getDocs(collection(as('bob'), 'users', 'alice', 'moodPhotos'))); // a foto de perfil não abre as de humor
    await assertSucceeds(setDoc(ref('alice'), photo(jpeg(3000))));
    await assertSucceeds(deleteDoc(ref('alice')));
  });
  it('grande demais, outro formato, campo a mais ou hora inventada: recusa', async () => {
    await assertSucceeds(setDoc(ref('alice'), photo(jpeg(32000))));
    for (const p of [jpeg(32001), 'data:image/png;base64,AAAA', 'https://exemplo.com/foto.jpg', 123, '']) await assertFails(setDoc(ref('alice'), photo(p)));
    await assertFails(setDoc(ref('alice'), { ...photo(), nome: 'x' }));
    await assertFails(setDoc(ref('alice'), { photo: jpeg(2000), updatedAt: Timestamp.fromMillis(0) }));
  });
  it('bloquear, ou desfazer a conexão, fecha na hora pros dois', async () => {
    await assertSucceeds(setDoc(ref('alice'), photo()));
    await assertSucceeds(setDoc(ref('carol', 'carol'), photo()));
    const db = as('alice');
    const batch = writeBatch(db);
    batch.set(doc(db, 'users', 'alice', 'blocks', 'carol'), { name: 'Carol', createdAt: serverTimestamp() });
    for (const part of ['wants', 'intimate', 'facts', 'bell']) for (const uid of ['alice', 'carol']) batch.delete(doc(db, 'connections', AC, part, uid));
    batch.delete(doc(db, 'connections', AC));
    await assertSucceeds(batch.commit());
    await assertFails(getDoc(ref('carol')));
    await assertFails(getDoc(ref('alice', 'carol')));
    await assertSucceeds(getDoc(ref('bob')));
  });
  it('só com pedido ou convite pendente, ainda não vê', async () => {
    await assertSucceeds(setDoc(ref('alice'), photo()));
    await assertSucceeds(setDoc(doc(as('eve'), 'requests', pairId('alice', 'eve')), {
      from: 'eve', fromName: 'Eve', fromUsername: 'eve', to: 'alice', toUsername: 'alice', relation: 'amizade', createdAt: serverTimestamp(),
    }));
    await assertFails(getDoc(ref('eve')));
  });
  it('trocar a foto muda a hora do perfil no mesmo envio, sem mexer nos outros campos', async () => {
    const db = as('alice');
    const batch = writeBatch(db);
    batch.set(doc(db, 'users', 'alice', 'moodPhotos', 'perfil'), photo());
    batch.update(doc(db, 'users', 'alice'), { updatedAt: serverTimestamp() });
    await assertSucceeds(batch.commit());
  });
});

// ------------------------------------------------------------------
describe('convites', () => {
  const invite = (from = 'alice', relation = 'amizade') => ({
    from, fromName: 'Alice', label: 'Dani', relation,
    createdAt: serverTimestamp(), expiresAt: inAWeek(), usedBy: null,
  });

  it('cria convite próprio; código curto, outra pessoa ou validade longa falham', async () => {
    await assertSucceeds(setDoc(doc(as('alice'), 'invites', CODE), invite()));
    await assertFails(setDoc(doc(as('alice'), 'invites', 'curto'), invite()));
    await assertFails(setDoc(doc(as('alice'), 'invites', CODE + 'b'), invite('bob')));
    await assertFails(setDoc(doc(as('alice'), 'invites', CODE + 'c'), {
      ...invite(), expiresAt: Timestamp.fromMillis(Date.now() + 30 * 24 * 3600 * 1000),
    }));
  });

  it('quem tem o código lê; listar só os próprios', async () => {
    await setDoc(doc(as('alice'), 'invites', CODE), invite());
    await assertSucceeds(getDoc(doc(as('eve'), 'invites', CODE)));
    await assertSucceeds(getDocs(query(collection(as('alice'), 'invites'), where('from', '==', 'alice'))));
    await assertFails(getDocs(query(collection(as('eve'), 'invites'), where('from', '==', 'alice'))));
  });

  async function accept(db: Firestore, uid: string, from: string, relation: string, code = CODE) {
    const b = writeBatch(db);
    b.set(doc(db, 'connections', pairId(uid, from)), {
      members: [uid, from], relation, confirmedBy: { [uid]: true, [from]: true },
      inviteCode: code, createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
    });
    b.update(doc(db, 'invites', code), { usedBy: uid });
    return b.commit();
  }

  it('aceitar cria a conexão e marca o convite no mesmo batch', async () => {
    await setDoc(doc(as('alice'), 'invites', CODE), invite());
    await assertSucceeds(accept(as('eve'), 'eve', 'alice', 'amizade'));
  });

  it('não dá pra aceitar trocando a relação (amizade → namoro)', async () => {
    await setDoc(doc(as('alice'), 'invites', CODE), invite());
    await assertFails(accept(as('eve'), 'eve', 'alice', 'namoro'));
  });

  it('não dá pra criar conexão sem marcar o convite, nem reusar', async () => {
    await setDoc(doc(as('alice'), 'invites', CODE), invite());
    const db = as('eve');
    await assertFails(setDoc(doc(db, 'connections', pairId('eve', 'alice')), {
      members: ['eve', 'alice'], relation: 'amizade', confirmedBy: { eve: true, alice: true },
      inviteCode: CODE, createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
    }));
    await assertSucceeds(accept(db, 'eve', 'alice', 'amizade'));
    await env.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore() as unknown as Firestore, 'users', 'zoe'), { name: 'Zoe' });
    });
    await assertFails(accept(as('zoe'), 'zoe', 'alice', 'amizade')); // já usado
  });

  it('convite expirado não pode ser aceito', async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore() as unknown as Firestore, 'invites', CODE), {
        from: 'alice', fromName: 'Alice', label: 'Dani', relation: 'amizade',
        createdAt: Timestamp.now(), expiresAt: Timestamp.fromMillis(Date.now() - 1000), usedBy: null,
      });
    });
    await assertFails(accept(as('eve'), 'eve', 'alice', 'amizade'));
  });

  it('não aceita o próprio convite', async () => {
    await setDoc(doc(as('alice'), 'invites', CODE), invite());
    await assertFails(accept(as('alice'), 'alice', 'alice', 'amizade'));
  });
});

// ------------------------------------------------------------------
describe('usernames (@)', () => {
  it('logado lê o mapa pelo @; anônimo não; listar é proibido', async () => {
    await assertSucceeds(getDoc(doc(as('alice'), 'usernames', 'bob')));
    await assertFails(getDoc(doc(anon(), 'usernames', 'bob')));
    await assertFails(getDocs(collection(as('alice'), 'usernames')));
  });

  it('cada um só cria o próprio @, com e-mail de login batendo e campos válidos', async () => {
    await assertSucceeds(setDoc(doc(as('dave'), 'usernames', 'dave'), { uid: 'dave', updatedAt: serverTimestamp() }));
    await assertFails(setDoc(doc(as('eve'), 'usernames', 'outro'), { uid: 'eve', updatedAt: serverTimestamp() })); // e-mail não bate
    await assertFails(setDoc(doc(as('eve'), 'usernames', 'eve'), { uid: 'alice', updatedAt: serverTimestamp() }));
    await assertFails(setDoc(doc(as('eve'), 'usernames', 'eve'), { uid: 'eve', updatedAt: serverTimestamp(), admin: true }));
    await assertSucceeds(setDoc(doc(as('eve'), 'usernames', 'eve'), { uid: 'eve', updatedAt: serverTimestamp() }));
  });

  it('não dá pra reservar o @ de outra pessoa nem mudar o dono', async () => {
    await assertFails(setDoc(doc(as('eve'), 'usernames', 'bob'), { uid: 'eve', updatedAt: serverTimestamp() }));
    await assertFails(setDoc(doc(as('eve'), 'usernames', 'bob'), { uid: 'bob', updatedAt: serverTimestamp() }));
    await assertSucceeds(setDoc(doc(as('bob'), 'usernames', 'bob'), { uid: 'bob', updatedAt: serverTimestamp() }));
    await assertFails(setDoc(doc(as('bob'), 'usernames', 'bob'), { uid: 'eve', updatedAt: serverTimestamp() }));
    await assertFails(deleteDoc(doc(as('eve'), 'usernames', 'bob')));
    await assertSucceeds(deleteDoc(doc(as('bob'), 'usernames', 'bob')));
  });
});

describe('pedidos de conexão pelo @', () => {
  const request = (from = 'eve', to = 'carol', relation = 'amizade') => ({
    from,
    to,
    fromName: from.charAt(0).toUpperCase() + from.slice(1),
    fromUsername: from,
    toUsername: to,
    relation,
    createdAt: serverTimestamp(),
  });
  const RID = pairId('eve', 'carol');
  const reqRef = (db: Firestore, id = RID) => doc(db, 'requests', id);
  const connectFromRequest = (db: Firestore, uid: string, from: string, relation: string, id = pairId(uid, from)) => {
    const b = writeBatch(db);
    b.set(doc(db, 'connections', id), {
      members: [uid, from],
      relation,
      confirmedBy: { [uid]: true, [from]: true },
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    b.delete(doc(db, 'requests', id));
    return b.commit();
  };

  it('cria pedido pelo id do par; listar só os recebidos/enviados', async () => {
    await assertSucceeds(setDoc(reqRef(as('eve')), request()));
    await assertSucceeds(getDoc(reqRef(as('carol'))));
    await assertSucceeds(getDocs(query(collection(as('carol'), 'requests'), where('to', '==', 'carol'))));
    await assertSucceeds(getDocs(query(collection(as('eve'), 'requests'), where('from', '==', 'eve'))));
    await assertFails(getDoc(reqRef(as('alice'))));
    await assertFails(getDocs(query(collection(as('alice'), 'requests'), where('to', '==', 'carol'))));
    await assertFails(getDocs(query(collection(as('alice'), 'requests'), where('from', '==', 'eve'))));
    await assertFails(getDocs(collection(as('alice'), 'requests')));
  });

  it('recusa pedido inválido: sem login, em nome de outro, pra si, id errado, @ desconhecido, relação inválida, campo extra', async () => {
    await assertFails(setDoc(reqRef(anon()), request()));
    await assertFails(setDoc(reqRef(as('eve')), request('alice', 'bob'))); // em nome de outro / id errado
    await assertFails(setDoc(doc(as('eve'), 'requests', pairId('eve', 'eve')), request('eve', 'eve')));
    await assertFails(setDoc(doc(as('eve'), 'requests', 'qualquer'), request()));
    await assertFails(setDoc(doc(as('eve'), 'requests', pairId('eve', 'zoe')), request('eve', 'zoe'))); // @ desconhecido
    await assertFails(setDoc(reqRef(as('eve')), { ...request(), relation: 'inimizade' }));
    await assertFails(setDoc(reqRef(as('eve')), { ...request(), extra: true }));
    await assertFails(setDoc(reqRef(as('eve')), { ...request(), createdAt: Timestamp.now() }));
    await assertFails(setDoc(reqRef(as('eve')), { ...request(), fromName: '' }));
  });

  it('não cria pedido pra quem já está conectado nem deixa alterar pedido existente', async () => {
    await assertFails(setDoc(doc(as('alice'), 'requests', pairId('alice', 'bob')), request('alice', 'bob'))); // já namoram
    await assertSucceeds(setDoc(reqRef(as('eve')), request()));
    await assertFails(updateDoc(reqRef(as('eve')), { relation: 'namoro' }));
    await assertFails(setDoc(reqRef(as('eve')), { ...request(), relation: 'namoro' }));
  });

  it('destinatário aceita: cria a conexão com a relação pedida e apaga o pedido no mesmo batch', async () => {
    await assertSucceeds(setDoc(reqRef(as('eve')), request('eve', 'carol')));
    await assertSucceeds(connectFromRequest(as('carol'), 'carol', 'eve', 'amizade'));
    await env.withSecurityRulesDisabled(async (ctx) => {
      const db = ctx.firestore() as unknown as Firestore;
      const conn = await getDoc(doc(db, 'connections', pairId('carol', 'eve')));
      if (!conn.exists()) throw new Error('conexão não foi criada');
      const req = await getDoc(doc(db, 'requests', pairId('carol', 'eve')));
      if (req.exists()) throw new Error('pedido não foi apagado');
    });
  });

  it('só o destinatário aceita; remetente não aceita o próprio pedido', async () => {
    await assertSucceeds(setDoc(reqRef(as('eve')), request('eve', 'carol')));
    await assertFails(connectFromRequest(as('eve'), 'eve', 'carol', 'amizade'));
  });

  it('não aceita mudando a relação nem sem apagar o pedido', async () => {
    await assertSucceeds(setDoc(reqRef(as('eve')), request('eve', 'carol')));
    await assertFails(connectFromRequest(as('carol'), 'carol', 'eve', 'namoro'));
    const db = as('carol');
    await assertFails(setDoc(doc(db, 'connections', pairId('carol', 'eve')), {
      members: ['carol', 'eve'], relation: 'amizade', confirmedBy: { carol: true, eve: true },
      createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
    }));
  });

  it('destinatário recusa e remetente cancela; estranho não apaga', async () => {
    await assertSucceeds(setDoc(reqRef(as('eve')), request('eve', 'carol')));
    await assertFails(deleteDoc(doc(as('alice'), 'requests', pairId('eve', 'carol'))));
    await assertSucceeds(deleteDoc(doc(as('carol'), 'requests', pairId('eve', 'carol')))); // recusa
    await assertSucceeds(setDoc(reqRef(as('eve')), request('eve', 'carol')));
    await assertSucceeds(deleteDoc(doc(as('eve'), 'requests', pairId('eve', 'carol')))); // cancela
  });
});

// ------------------------------------------------------------------
describe('conexões e confirmação', () => {
  it('só membros leem', async () => {
    await assertSucceeds(getDoc(doc(as('bob'), 'connections', AB)));
    await assertFails(getDoc(doc(as('eve'), 'connections', AB)));
  });

  it('propor outra relação zera as confirmações e deixa só a minha', async () => {
    await assertSucceeds(updateDoc(doc(as('alice'), 'connections', AB), {
      relation: 'amizade', confirmedBy: { alice: true }, updatedAt: serverTimestamp(),
    }));
  });

  it('não dá pra propor confirmando pelo outro', async () => {
    await assertFails(updateDoc(doc(as('alice'), 'connections', AB), {
      relation: 'amizade', confirmedBy: { alice: true, bob: true }, updatedAt: serverTimestamp(),
    }));
  });

  it('cada um confirma ou retira só a própria confirmação', async () => {
    await assertSucceeds(updateDoc(doc(as('alice'), 'connections', AB), {
      'confirmedBy.alice': deleteField(), updatedAt: serverTimestamp(),
    }));
    await assertFails(updateDoc(doc(as('alice'), 'connections', AB), {
      'confirmedBy.bob': deleteField(), updatedAt: serverTimestamp(),
    }));
    await assertSucceeds(updateDoc(doc(as('alice'), 'connections', AB), {
      'confirmedBy.alice': true, updatedAt: serverTimestamp(),
    }));
  });

  it('não dá pra trocar os membros', async () => {
    await assertFails(updateDoc(doc(as('alice'), 'connections', AB), {
      members: ['alice', 'eve'], updatedAt: serverTimestamp(),
    }));
  });

  it('estranho não mexe', async () => {
    await assertFails(updateDoc(doc(as('eve'), 'connections', AB), {
      'confirmedBy.eve': true, updatedAt: serverTimestamp(),
    }));
    await assertFails(deleteDoc(doc(as('eve'), 'connections', AB)));
  });
});

// ------------------------------------------------------------------
describe('wants (o que eu quero)', () => {
  const w = (values: Record<string, unknown>) => ({ values, updatedAt: serverTimestamp() });

  it('membros leem; estranho não', async () => {
    await assertSucceeds(getDoc(doc(as('alice'), 'connections', AB, 'wants', 'bob')));
    await assertFails(getDoc(doc(as('eve'), 'connections', AB, 'wants', 'bob')));
  });
  it('cada um escreve só o seu, com chaves conhecidas e 0–100', async () => {
    await assertSucceeds(setDoc(doc(as('alice'), 'connections', AB, 'wants', 'alice'), w({ carinho: 70, comida: 0 })));
    await assertFails(setDoc(doc(as('alice'), 'connections', AB, 'wants', 'bob'), w({ carinho: 70 })));
    await assertFails(setDoc(doc(as('alice'), 'connections', AB, 'wants', 'alice'), w({ carinho: 101 })));
    await assertFails(setDoc(doc(as('alice'), 'connections', AB, 'wants', 'alice'), w({ carinho: 50.5 })));
    await assertFails(setDoc(doc(as('alice'), 'connections', AB, 'wants', 'alice'), w({ dinheiro: 50 })));
    await assertFails(setDoc(doc(as('alice'), 'connections', AB, 'wants', 'alice'), w({ sexo: 50 }))); // íntimo no lugar errado
  });
});

// ------------------------------------------------------------------
describe('intimate (parte íntima)', () => {
  const w = (values: Record<string, unknown>) => ({ values, updatedAt: serverTimestamp() });
  const ref = (db: Firestore, uid: string, conn = AB) => doc(db, 'connections', conn, 'intimate', uid);

  it('aberto em namoro com os dois confirmados', async () => {
    await assertSucceeds(getDoc(ref(as('alice'), 'bob')));
    await assertSucceeds(setDoc(ref(as('alice'), 'alice'), w({ sexo: 40, intensidade: 60 })));
  });

  it('nunca aberto pra estranho', async () => {
    await assertFails(getDoc(ref(as('eve'), 'bob')));
  });

  it('fechado em amizade', async () => {
    await assertFails(getDoc(ref(as('alice'), 'carol', AC)));
    await assertFails(setDoc(ref(as('alice'), 'alice', AC), w({ sexo: 40 })));
  });

  it('fecha na hora quando alguém propõe rebaixar pra amizade', async () => {
    await updateDoc(doc(as('bob'), 'connections', AB), {
      relation: 'amizade', confirmedBy: { bob: true }, updatedAt: serverTimestamp(),
    });
    await assertFails(getDoc(ref(as('alice'), 'bob')));
    await assertFails(getDoc(ref(as('bob'), 'bob')));
  });

  it('fecha quando qualquer um retira a confirmação', async () => {
    await updateDoc(doc(as('bob'), 'connections', AB), {
      'confirmedBy.bob': deleteField(), updatedAt: serverTimestamp(),
    });
    await assertFails(getDoc(ref(as('alice'), 'bob')));
    await assertFails(setDoc(ref(as('alice'), 'alice'), w({ sexo: 40 })));
  });

  it('fecha quando proposto namoro mas o outro ainda não confirmou', async () => {
    await updateDoc(doc(as('alice'), 'connections', AC), {
      relation: 'namoro', confirmedBy: { alice: true }, updatedAt: serverTimestamp(),
    });
    await assertFails(setDoc(ref(as('alice'), 'alice', AC), w({ sexo: 40 })));
  });

  it('valida chaves e valores', async () => {
    await assertFails(setDoc(ref(as('alice'), 'alice'), w({ carinho: 40 })));
    await assertFails(setDoc(ref(as('alice'), 'alice'), w({ sexo: -1 })));
  });

  it('apagar o próprio dado íntimo é sempre permitido', async () => {
    await updateDoc(doc(as('bob'), 'connections', AB), {
      'confirmedBy.bob': deleteField(), updatedAt: serverTimestamp(),
    });
    await assertSucceeds(deleteDoc(ref(as('bob'), 'bob')));
  });
});

// ------------------------------------------------------------------
describe('o que mudou no último Salvar (changed)', () => {
  const wants = (db: Firestore) => doc(db, 'connections', AB, 'wants', 'alice');
  const write = (values: object, changed: unknown) => setDoc(wants(as('alice')), { values, changed, updatedAt: serverTimestamp() });

  it('aceita só chaves que estão em values; app antigo, sem o campo, continua gravando', async () => {
    await assertSucceeds(write({ carinho: 80, comida: 20 }, ['carinho']));
    await assertSucceeds(write({ carinho: 80 }, []));
    await assertSucceeds(setDoc(wants(as('alice')), { values: { carinho: 10 }, updatedAt: serverTimestamp() }));
    await assertFails(write({ carinho: 80 }, ['comida']));
    await assertFails(write({ carinho: 80 }, ['carinho', 'carinho']));
    await assertFails(write({ carinho: 80 }, 'carinho'));
  });

  it('barrinha comum não anuncia a íntima', async () => {
    await assertFails(write({ carinho: 80 }, ['sexo']));
  });
});

describe('coisinhas do casal (facts)', () => {
  const facts = (db: Firestore, uid: string, conn = AB) => doc(db, 'connections', conn, 'facts', uid);
  const mine = (values: object, changed: string[] = []) => ({ values, changed, updatedAt: serverTimestamp() });

  it('os dois leem e cada um escreve só as suas', async () => {
    await assertSucceeds(setDoc(facts(as('alice'), 'alice'), mine({ cor: 'Lilás', serie: 'Dark' }, ['serie'])));
    await assertSucceeds(getDoc(facts(as('bob'), 'alice')));
    await assertFails(setDoc(facts(as('bob'), 'alice'), mine({ cor: 'Bege' })));
    await assertFails(getDoc(facts(as('carol'), 'alice')));
    await assertFails(getDoc(facts(as('eve'), 'alice')));
    await assertFails(getDoc(facts(anon(), 'alice')));
  });

  it('amizade não tem', async () => {
    await assertFails(setDoc(facts(as('alice'), 'alice', AC), mine({ cor: 'Lilás' })));
    await assertFails(getDoc(facts(as('alice'), 'carol', AC)));
  });

  it('valida chaves, tamanho e hora do servidor', async () => {
    const ref = facts(as('alice'), 'alice');
    await assertSucceeds(setDoc(ref, mine({ presente: 'a'.repeat(80) })));
    await assertFails(setDoc(ref, mine({ presente: 'a'.repeat(81) })));
    await assertFails(setDoc(ref, mine({ cor: '' })));
    await assertFails(setDoc(ref, mine({ cor: 7 })));
    await assertFails(setDoc(ref, mine({ senha: 'x' })));
    await assertFails(setDoc(ref, { ...mine({ cor: 'Lilás' }), extra: 1 }));
    await assertFails(setDoc(ref, { values: { cor: 'Lilás' }, updatedAt: Timestamp.fromMillis(0) }));
  });

  it('fecha quando alguém retira a confirmação; apagar as próprias continua podendo', async () => {
    await assertSucceeds(setDoc(facts(as('alice'), 'alice'), mine({ cor: 'Lilás' })));
    await assertSucceeds(updateDoc(doc(as('bob'), 'connections', AB), { 'confirmedBy.bob': deleteField(), updatedAt: serverTimestamp() }));
    await assertFails(getDoc(facts(as('bob'), 'alice')));
    await assertFails(setDoc(facts(as('alice'), 'alice'), mine({ cor: 'Azul' })));
    await assertFails(deleteDoc(facts(as('bob'), 'alice')));
    await assertSucceeds(deleteDoc(facts(as('alice'), 'alice')));
  });

  it('quem desfaz a conexão limpa as dos dois no mesmo batch, existindo ou não', async () => {
    await assertSucceeds(setDoc(facts(as('alice'), 'alice'), mine({ cor: 'Lilás' })));
    const db = as('bob');
    const b = writeBatch(db);
    for (const uid of ['alice', 'bob']) b.delete(facts(db, uid));
    b.delete(doc(db, 'connections', AB));
    await assertSucceeds(b.commit());
  });
});

describe('mural (recados do casal)', () => {
  const note = (author: string, text = 'oi') => ({ author, text, createdAt: serverTimestamp() });
  const col = (db: Firestore, conn = AB) => collection(db, 'connections', conn, 'mural');
  const ref = (db: Firestore, id: string, conn = AB) => doc(db, 'connections', conn, 'mural', id);
  const latest = (db: Firestore, conn = AB) => getDocs(query(col(db, conn), orderBy('createdAt', 'desc'), limit(30)));
  const closeAB = () => updateDoc(doc(as('bob'), 'connections', AB), { 'confirmedBy.bob': deleteField(), updatedAt: serverTimestamp() });

  beforeEach(async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      const db = ctx.firestore() as unknown as Firestore;
      await setDoc(ref(db, 'de-bob'), { author: 'bob', text: 'saudade', createdAt: Timestamp.now() });
      await setDoc(ref(db, 'de-alice'), { author: 'alice', text: 'também', createdAt: Timestamp.now() });
    });
  });

  it('os dois do namoro confirmado leem e postam', async () => {
    await assertSucceeds(latest(as('alice')));
    await assertSucceeds(getDoc(ref(as('bob'), 'de-alice')));
    await assertSucceeds(addDoc(col(as('alice')), note('alice')));
    await assertSucceeds(addDoc(col(as('bob')), note('bob')));
  });

  it('terceiro não lê nem escreve', async () => {
    await assertFails(latest(as('eve')));
    await assertFails(getDoc(ref(as('eve'), 'de-bob')));
    await assertFails(addDoc(col(as('eve')), note('eve')));
    await assertFails(deleteDoc(ref(as('eve'), 'de-bob')));
    await assertFails(latest(anon()));
    // carol é amiga da alice, mas não faz parte do namoro
    await assertFails(latest(as('carol')));
    await assertFails(addDoc(col(as('carol')), note('carol')));
  });

  it('amizade não abre o mural do casal', async () => {
    await assertFails(latest(as('alice'), AC));
    await assertFails(addDoc(col(as('alice'), AC), note('alice')));
    await assertFails(addDoc(col(as('carol'), AC), note('carol')));
  });

  it('namoro confirmado só de um lado não abre', async () => {
    await updateDoc(doc(as('alice'), 'connections', AC), {
      relation: 'namoro', confirmedBy: { alice: true }, updatedAt: serverTimestamp(),
    });
    await assertFails(latest(as('alice'), AC));
    await assertFails(addDoc(col(as('alice'), AC), note('alice')));
    await assertFails(addDoc(col(as('carol'), AC), note('carol')));
  });

  it('fecha na hora quando alguém retira a confirmação ou rebaixa pra amizade', async () => {
    await closeAB();
    await assertFails(latest(as('alice')));
    await assertFails(getDoc(ref(as('alice'), 'de-bob')));
    await assertFails(addDoc(col(as('alice')), note('alice')));
  });

  it('não dá pra postar em nome do outro, nem texto vazio, longo ou com campo extra', async () => {
    await assertFails(addDoc(col(as('alice')), note('bob')));
    await assertFails(addDoc(col(as('alice')), note('alice', '')));
    await assertFails(addDoc(col(as('alice')), note('alice', 'x'.repeat(281))));
    await assertSucceeds(addDoc(col(as('alice')), note('alice', 'x'.repeat(280))));
    await assertFails(addDoc(col(as('alice')), { ...note('alice'), fixado: true }));
    await assertFails(addDoc(col(as('alice')), { author: 'alice', text: 'oi' }));
    await assertFails(addDoc(col(as('alice')), { author: 'alice', text: 'oi', createdAt: Timestamp.fromMillis(0) }));
  });

  it('aceita foto pequena em JPEG, com ou sem texto, e recusa o resto', async () => {
    await assertSucceeds(addDoc(col(as('alice')), { ...note('alice'), photo: jpeg(32000) }));
    await assertSucceeds(addDoc(col(as('bob')), { ...note('bob', ''), photo: jpeg(2000) }));
    await assertFails(addDoc(col(as('alice')), { ...note('alice'), photo: jpeg(32001) }));
    await assertFails(addDoc(col(as('alice')), { ...note('alice'), photo: 'data:image/png;base64,AAAA' }));
    await assertFails(addDoc(col(as('alice')), { ...note('alice'), photo: 'https://exemplo.com/foto.jpg' }));
    await assertFails(addDoc(col(as('alice')), { ...note('alice'), photo: 'data:image/jpeg;base64,AA"><script>' }));
    await assertFails(addDoc(col(as('alice')), { ...note('alice'), photo: 123 }));
    // foto não abre o mural pra quem está de fora
    await assertFails(addDoc(col(as('eve')), { ...note('eve'), photo: jpeg(2000) }));
  });

  it('aceita desenho em traços, sozinho, e recusa o resto', async () => {
    const drawing = '1;10,500,330,480,230;42,425,375';
    const full = '1;00' + ',1000,1000'.repeat(3199);
    await assertSucceeds(addDoc(col(as('alice')), { ...note('alice', ''), drawing }));
    await assertSucceeds(addDoc(col(as('bob')), { ...note('bob', ''), drawing: full }));
    for (const bad of ['', '1', '1;', '2;10,500,330', '1;60,500,330', '1;13,500,330', '1;10,500', '1;10,5,5;', `${drawing}<svg>`, `<svg>${drawing}`, full + ',1000,1000', 123]) {
      await assertFails(addDoc(col(as('alice')), { ...note('alice', ''), drawing: bad }));
    }
    // O que já existia continua igual pra quem está na versão anterior do app.
    await assertSucceeds(addDoc(col(as('alice')), { ...note('alice'), photo: jpeg(2000), emoji: '💜' }));
    await assertFails(addDoc(col(as('eve')), { ...note('eve', ''), drawing }));
    await closeAB();
    await assertFails(addDoc(col(as('alice')), { ...note('alice', ''), drawing }));
  });

  it('aceita emoji em destaque, sozinho ou com texto, e recusa o que não é um emoji curto', async () => {
    await assertSucceeds(addDoc(col(as('alice')), { ...note('alice'), emoji: '💜' }));
    await assertSucceeds(addDoc(col(as('bob')), { ...note('bob', ''), emoji: '👨‍👩‍👧' }));
    await assertSucceeds(addDoc(col(as('alice')), { ...note('alice'), emoji: 'x'.repeat(16) }));
    await assertFails(addDoc(col(as('alice')), { ...note('alice'), emoji: 'x'.repeat(17) }));
    await assertFails(addDoc(col(as('alice')), { ...note('alice'), emoji: '' }));
    await assertFails(addDoc(col(as('alice')), { ...note('alice'), emoji: 7 }));
    // recado não nasce com reação
    await assertFails(addDoc(col(as('alice')), { ...note('alice'), reaction: '💜' }));
    await assertFails(addDoc(col(as('eve')), { ...note('eve'), emoji: '💜' }));
  });

  it('só quem recebeu o recado reage, troca e tira a reação', async () => {
    await assertSucceeds(updateDoc(ref(as('alice'), 'de-bob'), { reaction: '💜' }));
    await assertSucceeds(updateDoc(ref(as('alice'), 'de-bob'), { reaction: '🥰' }));
    await assertSucceeds(updateDoc(ref(as('alice'), 'de-bob'), { reaction: deleteField() }));
    // não reage ao próprio recado, nem quem está de fora
    await assertFails(updateDoc(ref(as('alice'), 'de-alice'), { reaction: '💜' }));
    await assertFails(updateDoc(ref(as('eve'), 'de-bob'), { reaction: '💜' }));
    await assertFails(updateDoc(ref(as('carol'), 'de-bob'), { reaction: '💜' }));
    await assertFails(updateDoc(ref(anon(), 'de-bob'), { reaction: '💜' }));
  });

  it('a reação não serve pra mexer em outro campo nem aceita valor longo', async () => {
    await assertFails(updateDoc(ref(as('alice'), 'de-bob'), { reaction: '💜', text: 'mudei' }));
    await assertFails(updateDoc(ref(as('alice'), 'de-bob'), { reaction: '💜', author: 'alice' }));
    await assertFails(updateDoc(ref(as('alice'), 'de-bob'), { emoji: '💜' }));
    await assertFails(updateDoc(ref(as('alice'), 'de-bob'), { reaction: 'x'.repeat(17) }));
    await assertFails(updateDoc(ref(as('alice'), 'de-bob'), { reaction: '' }));
    await assertFails(updateDoc(ref(as('alice'), 'de-bob'), { reaction: 1 }));
  });

  it('com o mural fechado ninguém reage', async () => {
    await closeAB();
    await assertFails(updateDoc(ref(as('alice'), 'de-bob'), { reaction: '💜' }));
  });

  it('recado não se edita', async () => {
    await assertFails(updateDoc(ref(as('alice'), 'de-alice'), { text: 'mudei' }));
    await assertFails(updateDoc(ref(as('bob'), 'de-alice'), { text: 'mudei' }));
  });

  it('só o autor apaga, e consegue mesmo com o mural fechado', async () => {
    await assertFails(deleteDoc(ref(as('alice'), 'de-bob')));
    await assertSucceeds(deleteDoc(ref(as('alice'), 'de-alice')));
    await closeAB();
    await assertSucceeds(getDocs(query(col(as('bob')), where('author', '==', 'bob'))));
    await assertSucceeds(deleteDoc(ref(as('bob'), 'de-bob')));
  });

  it('com o mural fechado ninguém lista os recados do outro', async () => {
    await closeAB();
    await assertFails(getDocs(query(col(as('alice')), where('author', '==', 'bob'))));
  });
});

// ------------------------------------------------------------------
describe('mural da amizade', () => {
  const note = (author: string, text = 'oi') => ({ author, text, createdAt: serverTimestamp() });
  const col = (db: Firestore, conn = AC) => collection(db, 'connections', conn, 'friendship', 'wall', 'mural');
  const ref = (db: Firestore, id: string, conn = AC) => doc(db, 'connections', conn, 'friendship', 'wall', 'mural', id);
  const couple = (db: Firestore, conn: string) => collection(db, 'connections', conn, 'mural');
  const latest = (c: ReturnType<typeof col>) => getDocs(query(c, orderBy('createdAt', 'desc'), limit(30)));
  const lastWeek = (db: Firestore) => getDocs(query(col(db), where('createdAt', '>=', Timestamp.fromMillis(Date.now() - 7 * 24 * 3600 * 1000)), orderBy('createdAt', 'desc'), limit(30)));
  const propose = (uid: string, conn: string, relation: string) => updateDoc(doc(as(uid), 'connections', conn), { relation, confirmedBy: { [uid]: true }, updatedAt: serverTimestamp() });
  const confirm = (uid: string, conn: string) => updateDoc(doc(as(uid), 'connections', conn), { [`confirmedBy.${uid}`]: true, updatedAt: serverTimestamp() });
  const old = (days: number) => Timestamp.fromMillis(Date.now() - days * 24 * 3600 * 1000);

  beforeEach(async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      const db = ctx.firestore() as unknown as Firestore;
      await setDoc(ref(db, 'de-carol'), { author: 'carol', text: 'bora?', createdAt: Timestamp.now() });
      await setDoc(ref(db, 'de-alice'), { author: 'alice', text: 'bora', createdAt: Timestamp.now() });
      await setDoc(doc(db, 'connections', AB, 'mural', 'de-bob'), { author: 'bob', text: 'segredo do namoro', createdAt: Timestamp.now() });
    });
  });

  it('amizade confirmada pelos dois: cada um lê, posta, reage e apaga o seu', async () => {
    await assertSucceeds(latest(col(as('alice'))));
    await assertSucceeds(lastWeek(as('carol')));
    await assertSucceeds(addDoc(col(as('alice')), { ...note('alice'), photo: jpeg(2000), emoji: '💜' }));
    await assertSucceeds(addDoc(col(as('carol')), { ...note('carol', ''), drawing: '1;10,500,330' }));
    await assertSucceeds(updateDoc(ref(as('alice'), 'de-carol'), { reaction: '💜' }));
    await assertFails(updateDoc(ref(as('alice'), 'de-alice'), { reaction: '💜' }));
    await assertFails(updateDoc(ref(as('carol'), 'de-alice'), { text: 'mudei' }));
    await assertFails(deleteDoc(ref(as('alice'), 'de-carol')));
    await assertSucceeds(deleteDoc(ref(as('alice'), 'de-alice')));
  });

  it('vale o mesmo limite de conteúdo do mural do casal', async () => {
    await assertFails(addDoc(col(as('alice')), note('carol')));
    await assertFails(addDoc(col(as('alice')), note('alice', '')));
    await assertFails(addDoc(col(as('alice')), note('alice', 'x'.repeat(281))));
    await assertFails(addDoc(col(as('alice')), { ...note('alice'), photo: jpeg(32001) }));
    await assertFails(addDoc(col(as('alice')), { ...note('alice', ''), drawing: '<svg>' }));
    await assertFails(addDoc(col(as('alice')), { ...note('alice'), createdAt: old(1) }));
    await assertFails(setDoc(doc(as('alice'), 'connections', AC, 'friendship', 'outro'), { x: 1 }));
    await assertFails(addDoc(collection(as('alice'), 'connections', AC, 'friendship', 'outro', 'mural'), note('alice')));
  });

  it('estranho, sem login e o namorado de um deles ficam de fora', async () => {
    for (const db of [as('eve'), as('bob'), anon()]) {
      await assertFails(latest(col(db)));
      await assertFails(getDoc(ref(db, 'de-carol')));
      await assertFails(addDoc(col(db), note('eve')));
      await assertFails(updateDoc(ref(db, 'de-carol'), { reaction: '💜' }));
      await assertFails(deleteDoc(ref(db, 'de-carol')));
    }
  });

  it('amizade não confirmada pelos dois fica fechada', async () => {
    await updateDoc(doc(as('carol'), 'connections', AC), { 'confirmedBy.carol': deleteField(), updatedAt: serverTimestamp() });
    for (const [me, theirs] of [['alice', 'de-carol'], ['carol', 'de-alice']]) {
      await assertFails(latest(col(as(me))));
      await assertFails(getDoc(ref(as(me), theirs)));
      await assertFails(addDoc(col(as(me)), note(me)));
      await assertFails(updateDoc(ref(as(me), theirs), { reaction: '💜' }));
    }
    // Apagar o que é seu continua valendo.
    await assertSucceeds(getDocs(query(col(as('carol')), where('author', '==', 'carol'))));
    await assertSucceeds(deleteDoc(ref(as('carol'), 'de-carol')));
  });

  it('namoro rebaixado pra amizade: os recados do namoro ficam fechados, e só o namoro confirmado de novo os traz de volta', async () => {
    await propose('bob', AB, 'amizade');
    await confirm('alice', AB);
    await assertSucceeds(latest(col(as('alice'), AB)));
    await assertFails(latest(couple(as('alice'), AB)));
    await assertFails(getDoc(doc(as('alice'), 'connections', AB, 'mural', 'de-bob')));
    await assertFails(addDoc(couple(as('alice'), AB), note('alice')));
    await assertSucceeds(addDoc(col(as('alice'), AB), note('alice')));
    await propose('alice', AB, 'namoro');
    await assertFails(latest(couple(as('alice'), AB)));
    await confirm('bob', AB);
    await assertSucceeds(latest(couple(as('alice'), AB)));
  });

  it('amizade que vira namoro: o que já estava continua à vista, e recado novo vai pro mural do casal', async () => {
    await propose('alice', AC, 'namoro');
    await assertFails(latest(col(as('carol'))));
    await confirm('carol', AC);
    await assertSucceeds(latest(col(as('carol'))));
    await assertSucceeds(updateDoc(ref(as('carol'), 'de-alice'), { reaction: '💜' }));
    await assertFails(addDoc(col(as('carol')), note('carol')));
    await assertSucceeds(addDoc(couple(as('carol'), AC), note('carol')));
  });

  it('desenho com mais de 30 dias: qualquer um dos dois apaga, nos dois murais; recado e desenho novo, só o autor', async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      const db = ctx.firestore() as unknown as Firestore;
      const art = (author: string, days: number) => ({ author, text: '', drawing: '1;10,500,330', createdAt: old(days) });
      await setDoc(ref(db, 'velho'), art('carol', 31));
      await setDoc(ref(db, 'novo'), art('carol', 29));
      await setDoc(ref(db, 'texto-velho'), { author: 'carol', text: 'oi', createdAt: old(31) });
      await setDoc(doc(db, 'connections', AB, 'mural', 'velho'), art('bob', 31));
    });
    await assertFails(deleteDoc(ref(as('eve'), 'velho')));
    await assertFails(deleteDoc(ref(as('alice'), 'novo')));
    await assertFails(deleteDoc(ref(as('alice'), 'texto-velho')));
    await assertSucceeds(deleteDoc(ref(as('alice'), 'velho')));
    await assertSucceeds(deleteDoc(doc(as('alice'), 'connections', AB, 'mural', 'velho')));
  });

  it('denúncia de recado da amizade leva a cópia fiel', async () => {
    const post = { author: 'carol', text: 'ofensa', createdAt: Timestamp.fromMillis(1_700_000_000_000) };
    await env.withSecurityRulesDisabled(async (ctx) => setDoc(ref(ctx.firestore() as unknown as Firestore, 'p1'), post));
    const send = (data: object) => addDoc(collection(as('alice'), 'reports'), {
      from: 'alice', against: 'carol', againstName: 'Carol', reason: 'assedio', details: '', postId: 'p1', createdAt: serverTimestamp(), ...data,
    });
    await assertSucceeds(send({ post }));
    await assertFails(send({ post: { ...post, text: 'inventado' } }));
    await assertFails(send({ post, postId: 'nao-existe' }));
  });

  it('excluir a conta acha também os recados da amizade, na mesma busca de antes', async () => {
    const mine = await assertSucceeds(getDocs(query(collectionGroup(as('carol'), 'mural'), where('author', '==', 'carol'))));
    if (mine.size !== 1) throw new Error(`esperava 1 recado, veio ${mine.size}`);
    await assertSucceeds(deleteDoc(mine.docs[0].ref));
  });
});

// ------------------------------------------------------------------
describe('bloqueios', () => {
  const block = (name = 'Alguém') => ({ name, createdAt: serverTimestamp() });
  const ref = (db: Firestore, owner: string, other: string) => doc(db, 'users', owner, 'blocks', other);
  const request = (from: string, to: string) => setDoc(doc(as(from), 'requests', pairId(from, to)), {
    from, to, fromName: from, fromUsername: from, toUsername: to, relation: 'amizade', createdAt: serverTimestamp(),
  });

  it('só o dono cria, lê, lista e apaga; a pessoa bloqueada não descobre', async () => {
    await assertSucceeds(setDoc(ref(as('carol'), 'carol', 'eve'), block('Eve')));
    await assertSucceeds(getDocs(collection(as('carol'), 'users', 'carol', 'blocks')));
    await assertFails(getDoc(ref(as('eve'), 'carol', 'eve')));
    await assertFails(getDocs(collection(as('eve'), 'users', 'carol', 'blocks')));
    await assertFails(deleteDoc(ref(as('eve'), 'carol', 'eve')));
    await assertFails(getDoc(ref(as('alice'), 'carol', 'eve'))); // nem quem está conectado
    await assertFails(setDoc(ref(as('eve'), 'carol', 'alice'), block()));
    await assertFails(setDoc(ref(as('carol'), 'carol', 'carol'), block()));
    await assertFails(setDoc(ref(as('carol'), 'carol', 'bob'), { ...block(), extra: 1 }));
    await assertFails(setDoc(ref(as('carol'), 'carol', 'bob'), block('x'.repeat(91))));
    await assertSucceeds(deleteDoc(ref(as('carol'), 'carol', 'eve')));
  });

  it('com bloqueio ninguém dos dois envia pedido; desbloqueando, volta', async () => {
    await assertSucceeds(setDoc(ref(as('carol'), 'carol', 'eve'), block('Eve')));
    await assertFails(request('eve', 'carol'));
    await assertFails(request('carol', 'eve'));
    await assertSucceeds(request('eve', 'bob')); // não afeta os outros
    await assertSucceeds(deleteDoc(ref(as('carol'), 'carol', 'eve')));
    await assertSucceeds(request('eve', 'carol'));
  });

  it('bloquear desfaz a conexão e limpa as barrinhas dos dois no mesmo batch', async () => {
    const db = as('alice');
    const b = writeBatch(db);
    b.set(ref(db, 'alice', 'bob'), block('Bob'));
    for (const sub of ['wants', 'intimate']) for (const u of ['alice', 'bob']) b.delete(doc(db, 'connections', AB, sub, u));
    b.delete(doc(db, 'connections', AB));
    await assertSucceeds(b.commit());
    await assertFails(getDoc(doc(as('bob'), 'users', 'alice')));
    await assertFails(request('bob', 'alice'));
  });

  it('limpa as barrinhas dos dois também com a parte íntima fechada', async () => {
    await updateDoc(doc(as('bob'), 'connections', AB), { 'confirmedBy.bob': deleteField(), updatedAt: serverTimestamp() });
    const db = as('alice');
    const b = writeBatch(db);
    for (const sub of ['wants', 'intimate']) for (const u of ['alice', 'bob']) b.delete(doc(db, 'connections', AB, sub, u));
    b.delete(doc(db, 'connections', AB));
    await assertSucceeds(b.commit());
  });

  it('não apaga a barrinha do outro sem desfazer a conexão, e estranho não apaga nada', async () => {
    await assertFails(deleteDoc(doc(as('alice'), 'connections', AB, 'wants', 'bob')));
    await assertFails(deleteDoc(doc(as('alice'), 'connections', AB, 'intimate', 'bob')));
    const db = as('eve');
    const b = writeBatch(db);
    b.delete(doc(db, 'connections', AB, 'wants', 'bob'));
    b.delete(doc(db, 'connections', AB));
    await assertFails(b.commit());
  });

  it('pedido e convite antigos não furam o bloqueio', async () => {
    await assertSucceeds(request('eve', 'carol'));
    await setDoc(doc(as('carol'), 'invites', CODE), {
      from: 'carol', fromName: 'Carol', label: 'x', relation: 'amizade', createdAt: serverTimestamp(), expiresAt: inAWeek(), usedBy: null,
    });
    await assertSucceeds(setDoc(ref(as('eve'), 'eve', 'carol'), block('Carol')));
    const conn = { relation: 'amizade', confirmedBy: { eve: true, carol: true }, createdAt: serverTimestamp(), updatedAt: serverTimestamp() };
    const id = pairId('eve', 'carol');
    const c = as('carol');
    const viaRequest = writeBatch(c);
    viaRequest.set(doc(c, 'connections', id), { ...conn, members: ['eve', 'carol'] });
    viaRequest.delete(doc(c, 'requests', id));
    await assertFails(viaRequest.commit());
    const e = as('eve');
    const viaInvite = writeBatch(e);
    viaInvite.set(doc(e, 'connections', id), { ...conn, members: ['eve', 'carol'], inviteCode: CODE });
    viaInvite.update(doc(e, 'invites', CODE), { usedBy: 'eve' });
    await assertFails(viaInvite.commit());
  });
});

// ------------------------------------------------------------------
describe('denúncias', () => {
  const report = (from: string, against: string) => ({
    from, against, againstName: against, reason: 'assedio', details: '', createdAt: serverTimestamp(),
  });
  const send = (uid: string, data: Record<string, unknown>) => addDoc(collection(as(uid), 'reports'), data);
  const post = { author: 'bob', text: 'ofensa', createdAt: Timestamp.fromMillis(1_700_000_000_000) };

  beforeEach(async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore() as unknown as Firestore, 'connections', AB, 'mural', 'p1'), post);
    });
  });

  it('denuncia quem está conectado ou mandou pedido; sem contato não', async () => {
    await assertSucceeds(send('alice', report('alice', 'bob')));
    await assertFails(send('eve', report('eve', 'carol')));
    await assertSucceeds(setDoc(doc(as('eve'), 'requests', pairId('eve', 'carol')), {
      from: 'eve', to: 'carol', fromName: 'Eve', fromUsername: 'eve', toUsername: 'carol', relation: 'amizade', createdAt: serverTimestamp(),
    }));
    await assertSucceeds(send('carol', report('carol', 'eve')));
  });

  it('recusa em nome de outro, contra si, motivo inválido, texto longo e campo extra', async () => {
    await assertFails(send('alice', report('carol', 'alice')));
    await assertFails(send('alice', report('alice', 'alice')));
    await assertFails(send('alice', { ...report('alice', 'bob'), reason: 'chato' }));
    await assertFails(send('alice', { ...report('alice', 'bob'), details: 'x'.repeat(501) }));
    await assertFails(send('alice', { ...report('alice', 'bob'), extra: true }));
    await assertFails(addDoc(collection(anon(), 'reports'), report('alice', 'bob')));
  });

  it('recado denunciado precisa ser cópia fiel do original e ser da pessoa', async () => {
    await assertSucceeds(send('alice', { ...report('alice', 'bob'), postId: 'p1', post }));
    await assertFails(send('alice', { ...report('alice', 'bob'), postId: 'p1', post: { ...post, text: 'inventado' } }));
    await assertFails(send('alice', { ...report('alice', 'bob'), postId: 'nao-existe', post }));
    await assertFails(send('alice', { ...report('alice', 'bob'), post }));
    await assertFails(send('alice', { ...report('alice', 'bob'), postId: 'p1' }));
    await assertFails(send('bob', { ...report('bob', 'alice'), postId: 'p1', post }));
  });

  it('desenho denunciado vai copiado, e a cópia não pode ser trocada', async () => {
    const art = { author: 'bob', text: '', drawing: '1;10,500,330,480,230', createdAt: Timestamp.fromMillis(1_700_000_000_000) };
    await env.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore() as unknown as Firestore, 'connections', AB, 'mural', 'd1'), art);
    });
    await assertSucceeds(send('alice', { ...report('alice', 'bob'), postId: 'd1', post: art }));
    await assertFails(send('alice', { ...report('alice', 'bob'), postId: 'd1', post: { ...art, drawing: '1;10,1,1' } }));
  });

  it('foto do humor só vai se for a que a pessoa está mostrando pra quem denuncia', async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      await updateDoc(doc(ctx.firestore() as unknown as Firestore, 'statuses', 'alice'), { photo: jpeg(2000) });
    });
    await assertSucceeds(send('bob', { ...report('bob', 'alice'), moodPhoto: jpeg(2000) }));
    await assertFails(send('bob', { ...report('bob', 'alice'), moodPhoto: jpeg(2001) }));
    await assertFails(send('carol', { ...report('carol', 'alice'), moodPhoto: jpeg(2000) })); // conectada, mas não vê o humor
    await assertFails(send('alice', { ...report('alice', 'bob'), moodPhoto: jpeg(2000) })); // ele não mostrou nada
  });

  it('foto de perfil denunciada: só igual à do banco, e só por quem está conectado', async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore() as unknown as Firestore, 'users', 'alice', 'moodPhotos', 'perfil'), { photo: jpeg(2000) });
    });
    await assertSucceeds(send('carol', { ...report('carol', 'alice'), profilePhoto: jpeg(2000) }));
    await assertFails(send('carol', { ...report('carol', 'alice'), profilePhoto: jpeg(2001) }));
    await assertFails(send('eve', { ...report('eve', 'alice'), profilePhoto: jpeg(2000) }));
    await assertFails(send('alice', { ...report('alice', 'bob'), profilePhoto: jpeg(2000) })); // ele não tem foto
  });

  it('ninguém lê, muda ou apaga denúncia pelo app', async () => {
    const r = await send('alice', report('alice', 'bob'));
    await assertFails(getDoc(doc(as('alice'), 'reports', r.id)));
    await assertFails(getDoc(doc(as('bob'), 'reports', r.id)));
    await assertFails(getDocs(query(collection(as('bob'), 'reports'), where('against', '==', 'bob'))));
    await assertFails(deleteDoc(doc(as('alice'), 'reports', r.id)));
    await assertFails(updateDoc(doc(as('alice'), 'reports', r.id), { reason: 'outro' }));
  });
});

// ------------------------------------------------------------------
describe('excluir conta', () => {
  it('acha e apaga os próprios recados de qualquer mural, até com a conexão já desfeita', async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      const db = ctx.firestore() as unknown as Firestore;
      await setDoc(doc(db, 'connections', AB, 'mural', 'de-bob'), { author: 'bob', text: 'oi', createdAt: Timestamp.now() });
      await deleteDoc(doc(db, 'connections', AB));
    });
    const mine = await assertSucceeds(getDocs(query(collectionGroup(as('bob'), 'mural'), where('author', '==', 'bob'))));
    if (mine.size !== 1) throw new Error(`esperava 1 recado, veio ${mine.size}`);
    await assertSucceeds(deleteDoc(mine.docs[0].ref));
    await assertFails(getDocs(query(collectionGroup(as('eve'), 'mural'), where('author', '==', 'bob'))));
    await assertFails(getDocs(collectionGroup(as('eve'), 'mural')));
  });

  it('cada um apaga o próprio perfil, humor e @; ninguém apaga o do outro', async () => {
    for (const col of ['users', 'statuses', 'usernames']) {
      await assertFails(deleteDoc(doc(as('eve'), col, 'alice')));
      await assertSucceeds(deleteDoc(doc(as('alice'), col, 'alice')));
    }
  });
});
