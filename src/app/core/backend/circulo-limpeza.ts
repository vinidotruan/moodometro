import type * as FS from 'firebase/firestore';

/**
 * O Círculo (app de hábitos) usa o mesmo login e o mesmo banco, tudo dentro de `apps/circulo`.
 * Excluir a conta aqui apaga o login dos dois apps, então apaga também o que é do usuário lá.
 * Segue a lista do "Apagar dados do Círculo" do próprio Círculo (deleteMyData + leave).
 * Lá os recados, as fotos a caminho e os pedidos de foto têm outro nome (`recados`, `fotosACaminho`, `pedidosFoto`):
 * as buscas por grupo do Moodômetro (`mural`, `passing`, `asks`) não chegam neles.
 */
export const CIRCULO = 'apps/circulo';

/** O caminho é do Moodômetro (raiz), não do Círculo. */
export const isMoodometroPath = (path: string): boolean => !path.startsWith('apps/');

const BATCH_MAX = 400;
const DAY_CUTOFF_HOUR = 4;
/** Semanas da dupla que ainda podem existir no banco (5 do TTL, mais uma de folga). */
const WEEKS = 6;
const PARTS = ['names', 'faces', 'mood', 'wants', 'intimate', 'facts', 'bell'] as const;

const pad = (n: number) => String(n).padStart(2, '0');

/** Semana ISO (AAAA-Wss) do dia de hábito (vira às 4h), como o Círculo grava. */
export function circuloWeeks(now: number): string[] {
  const day = new Date(now);
  if (day.getHours() < DAY_CUTOFF_HOUR) day.setDate(day.getDate() - 1);
  return Array.from({ length: WEEKS }, (_, i) => {
    const d = new Date(day.getFullYear(), day.getMonth(), day.getDate() - 7 * i, 12);
    d.setDate(d.getDate() + 3 - ((d.getDay() + 6) % 7));
    const year = d.getFullYear();
    const week = Math.floor(Math.round((d.getTime() - new Date(year, 0, 1, 12).getTime()) / 864e5) / 7) + 1;
    return `${year}-W${pad(week)}`;
  });
}

interface CirculoConn {
  members: string[];
  relation?: string;
  confirmedBy?: Record<string, unknown>;
}

/**
 * Sem as regras do Círculo no banco, ler `apps/circulo` dá `permission-denied`: aí não há o que apagar e a exclusão segue.
 * Outro erro sobe, pra pessoa tentar de novo.
 */
export async function deleteCirculoData(sdk: typeof FS, db: FS.Firestore, uid: string, username: string, now = Date.now()): Promise<void> {
  const { doc, collection, query, where, getDoc, getDocFromServer, getDocsFromServer, writeBatch, Timestamp } = sdk;
  const at = (...path: string[]) => doc(db, CIRCULO, ...path);
  const deleteAll = async (refs: readonly FS.DocumentReference[]) => {
    for (let i = 0; i < refs.length; i += BATCH_MAX) {
      const batch = writeBatch(db);
      refs.slice(i, i + BATCH_MAX).forEach((ref) => batch.delete(ref));
      await batch.commit();
    }
  };
  let first: FS.QuerySnapshot;
  try {
    first = await getDocsFromServer(query(collection(db, CIRCULO, 'connections'), where('members', 'array-contains', uid)));
  } catch (e) {
    if ((e as { code?: string })?.code === 'permission-denied') return;
    throw e;
  }
  // A chave pública sai primeiro: com o Círculo aberto em outra aba, ele regrava as chaves de users/{uid}/keys
  // só enquanto publicKeys/{uid} existe. A passada final no fim pega o que ele gravou antes disso.
  await deleteAll([at('publicKeys', uid)]);
  const mine = (name: string, field: string) => getDocsFromServer(query(collection(db, CIRCULO, name), where(field, '==', uid)));
  const inside = (name: string) => getDocsFromServer(collection(db, CIRCULO, 'users', uid, name));
  const found = await Promise.all([
    mine('requests', 'from'), mine('requests', 'to'), mine('invites', 'from'),
    ...['blocks', 'moodPhotos', 'keys', 'habits', 'habitWeeks'].map(inside),
  ]);
  await deleteAll(found.flatMap((s) => s.docs.map((d) => d.ref)));

  const weeks = circuloWeeks(now);
  for (const c of first.docs) {
    const id = c.id;
    const conn = c.data() as CirculoConn;
    // A hora do widget: o endereço só se sabe lendo o `bell` de cada um. Se falhar, sobra uma hora solta.
    try {
      const bells = writeBatch(db);
      for (const m of conn.members) {
        const address = (await getDoc(at('connections', id, 'bell', m))).data()?.['address'];
        if (typeof address === 'string') bells.delete(at('bells', address));
      }
      await bells.commit();
    } catch (e) {
      console.warn('[conta] hora do Círculo', e);
    }
    const coupleOpen = conn.relation === 'namoro' && conn.members.every((m) => conn.confirmedBy?.[m]);
    const col = (...path: string[]) => collection(db, CIRCULO, 'connections', id, ...path);
    const lists = await Promise.all([
      getDocsFromServer(coupleOpen ? col('recados') : query(col('recados'), where('author', '==', uid))),
      getDocsFromServer(query(col('friendship', 'wall', 'recados'), where('author', '==', uid))),
      getDocsFromServer(col('fotosACaminho')),
      getDocsFromServer(col('pedidosFoto')),
    ]);
    // Os meus e as fotos a caminho saem sozinhos; o mural do casal de quem não sou eu só junto com a conexão.
    const [couple, ...rest] = lists;
    const alone = [...rest.flatMap((s) => s.docs), ...couple.docs.filter((d) => d.data()['author'] === uid)].map((d) => d.ref);
    await deleteAll(alone);
    // Semanas da dupla mais velhas que as 6 acima (a varredura do Círculo não rodou): só as vencidas dá pra listar.
    // Uma hora de folga pro relógio do aparelho. `points` não tem list: essas, se houver, ficam (cifradas).
    try {
      const old = await getDocsFromServer(query(col('habitDays'), where('expireAt', '<', Timestamp.fromMillis(now - 36e5))));
      await deleteAll(old.docs.map((d) => d.ref));
    } catch (e) {
      console.warn('[conta] semanas vencidas do Círculo', e);
    }
    const last = writeBatch(db);
    couple.docs.filter((d) => d.data()['author'] !== uid).forEach((d) => last.delete(d.ref));
    for (const m of conn.members) {
      PARTS.forEach((part) => last.delete(at('connections', id, part, m)));
      last.delete(at('connections', id, 'habitAsk', m));
      weeks.forEach((w) => {
        last.delete(at('connections', id, 'habitDays', `${m}_${w}`));
        last.delete(at('connections', id, 'points', `${m}_${w}`));
      });
    }
    last.delete(c.ref);
    await last.commit();
  }

  const uname = username ? await getDocFromServer(at('usernames', username)) : null;
  await deleteAll([
    at('statuses', uid), at('lockedKeys', uid),
    ...(uname?.exists() && uname.data()['uid'] === uid ? [uname.ref] : []),
  ]);
  // Passada final: chaves que uma aba aberta do Círculo regravou antes de a chave pública sair.
  await deleteAll((await inside('keys')).docs.map((d) => d.ref));
  await deleteAll([at('users', uid)]);
}
