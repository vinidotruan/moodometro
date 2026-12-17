import { computed, signal, WritableSignal } from '@angular/core';
import { Capacitor } from '@capacitor/core';
import type * as FS from 'firebase/firestore';
import { Mood, Relation } from '../../../lib/ui';
import { isDrawing } from '../../../lib/ui/drawing/drawing';
import { AuthUser, normalizeUsername } from '../auth/auth.types';
import { documentUrl } from '../config';
import { eraseLocalFirestore, firestore } from '../firebase';
import { storage } from '../storage';
import { isProfileDoc, isProfilePhoto, ProfilePhotos } from './profile-photo';
import {
  ALL_READY, Backend, Bell, BlockedPerson, ConnectionRequest, drawingExpired, EMPTY_MOOD_PREFS, FACT_MAX, FACTS, FEED_MAX_AGE_MS, intimateOpen, InvitePreview, isMoodPhoto, isMuralEmoji, isMuralPhoto, joinMurals, MoodPrefs, MURAL_MAX_TEXT, MURAL_PAGE, MuralPost, MyDay, newBellAddress, newInviteCode, Person, PersonChanges, REPORT_MAX_DETAILS, ReportInput, SavedChange, WANTS,
} from './types';

// ---------- formato dos documentos (espelha firestore.rules) ----------
interface ConnDoc {
  members: string[];
  relation: Relation;
  confirmedBy: Record<string, boolean>;
}
interface StatusDoc {
  mood: Mood;
  note: string;
  topics: string[];
  viewers: string[];
  sharedAt: FS.Timestamp | null;
  /** Cópia da minha foto desse humor: quem lê o humor lê a foto, e só essa. */
  photo?: string;
}
interface InviteDoc {
  from: string;
  fromName: string;
  label: string;
  relation: Relation;
  createdAt: FS.Timestamp | null;
  expiresAt: FS.Timestamp;
  usedBy: string | null;
}
/** Quanto o Salvar espera o servidor antes de seguir e deixar o envio pra depois. */
const SAVE_WAIT_MS = 6000;

/** Partes da conexão que cada um salva: um documento por pessoa, com o que mudou no último "Salvar". */
const PARTS = ['wants', 'intimate', 'facts'] as const;
type Part = (typeof PARTS)[number];
interface PartDoc<V = number | string> {
  values: Record<string, V>;
  /** Versões antigas do app não gravam isto: aí não vira aviso. */
  changed?: string[];
  updatedAt: FS.Timestamp | null;
}
interface MuralDoc {
  author: string;
  text: string;
  photo?: string;
  emoji?: string;
  drawing?: string;
  reaction?: string;
  createdAt: FS.Timestamp | null;
}
interface RequestDoc {
  from: string;
  to: string;
  fromName: string;
  fromUsername: string;
  toUsername: string;
  relation: Relation;
  createdAt: FS.Timestamp | null;
}

type Unsub = () => void;
const INVITE_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const RETRY_MS = 60_000;

/** Quanto o esqueleto espera uma resposta antes de a tela seguir com o que tem. */
const ANSWER_WAIT_MS = 6000;
const ANSWER_WAIT_OFFLINE_MS = 1500;
/**
 * O que está sendo esperado: false até responder. Sem chave, ninguém pediu, então não há o que esperar.
 * As chaves de cada conexão começam com o id dela.
 */
type Answers = Record<string, boolean>;
const START_ANSWERS: Answers = { status: false, connections: false, photos: false, requestsIn: false, requestsOut: false };
/** Vazio que veio só do cache quer dizer "ainda não sei", não "não existe". */
const isAnswer = (s: FS.DocumentSnapshot | FS.QuerySnapshot) => !s.metadata.fromCache || ('docs' in s ? !s.empty : s.exists());
/** Com isto o Firestore avisa também quando o servidor só confirma o vazio do cache. Não gera leitura nova. */
const WITH_METADATA = { includeMetadataChanges: true };
/** Um rascunho por conta: quem entra depois no mesmo aparelho não pode ver o recado não enviado do outro. */
const draftKey = (uid: string) => `mm.draft.${uid}`;
/** Chave antiga, sem dono. Só é apagada. */
const OLD_DRAFT_KEY = 'mm.draft';
const EMPTY_DRAFT: MyDay = { mood: null, note: '', topics: [], viewers: [], sharedAt: null };

export const pairId = (a: string, b: string) => (a < b ? `${a}_${b}` : `${b}_${a}`);
const iso = (t: FS.Timestamp | null | undefined) => (t ? t.toDate().toISOString() : null);

/**
 * Dados no Firestore, em tempo real.
 * Cada parte do estado é um signal alimentado por um onSnapshot; `people` junta tudo.
 */
export class FirestoreBackend implements Backend {
  readonly kind = 'firestore' as const;

  private sdk!: typeof FS;
  private db!: FS.Firestore;
  private user: AuthUser | null = null;
  private uid = '';

  private globalSubs: Unsub[] = [];
  private connSubs = new Map<string, Unsub[]>();
  private intimateSubs = new Map<string, Unsub[]>();
  private friendSubs = new Map<string, Unsub>();
  /** Pessoas com a tela já aberta: o mural da amizade delas vem por inteiro até eu sair da conta. */
  private readonly openedMurals = new Set<string>();
  /** Desenhos vencidos que este app já mandou apagar. */
  private readonly erasing = new Set<string>();
  private retryTimers: ReturnType<typeof setTimeout>[] = [];
  private answerTimers = new Map<string, ReturnType<typeof setTimeout>>();

  // ---------- estado cru ----------
  private readonly answers = signal<Answers>(START_ANSWERS);
  private readonly draft = signal<MyDay>(EMPTY_DRAFT);
  private readonly myStatus = signal<StatusDoc | null>(null);
  private readonly connections = signal<Record<string, ConnDoc>>({});
  private readonly names = signal<Record<string, string>>({});
  private readonly statuses = signal<Record<string, StatusDoc | null>>({});
  /** Fotos de perfil. chave: uid da outra pessoa. */
  private readonly faces = signal<Record<string, string | null>>({});
  /** Hora do perfil que já busquei, ou estou buscando, de cada pessoa. */
  private readonly faceVersions = new Map<string, string>();
  private profilePhotos!: ProfilePhotos;
  readonly myPhoto = signal<string | null>(null);
  /** chave: `${connId}/${uid}/${Part}` */
  private readonly partDocs = signal<Record<string, PartDoc | null>>({});
  private readonly invites = signal<{ code: string; data: InviteDoc }[]>([]);
  private readonly incomingRequestDocs = signal<{ id: string; data: RequestDoc }[]>([]);
  private readonly outgoingRequestDocs = signal<{ id: string; data: RequestDoc }[]>([]);
  readonly blocked = signal<BlockedPerson[]>([]);
  readonly incomingRequests = computed<ConnectionRequest[]>(() =>
    this.incomingRequestDocs().map(({ id, data }) => this.toRequest(id, data, true)),
  );
  readonly outgoingRequests = computed<ConnectionRequest[]>(() =>
    this.outgoingRequestDocs().map(({ id, data }) => this.toRequest(id, data, false)),
  );
  /** chave: uid da outra pessoa. Só tem entrada enquanto o namoro está confirmado pelos dois. */
  private readonly coupleMurals = signal<Record<string, MuralPost[]>>({});
  /** chave: uid da outra pessoa. Só tem entrada enquanto a relação, qualquer que seja, está confirmada pelos dois. */
  private readonly friendMurals = signal<Record<string, MuralPost[]>>({});
  readonly murals = computed<Record<string, MuralPost[]>>(() => {
    const [couple, friends] = [this.coupleMurals(), this.friendMurals()];
    return Object.fromEntries(Object.keys({ ...couple, ...friends }).map((id) => [id, joinMurals(couple[id], friends[id])]));
  });
  /** chave: id da conexão. */
  private readonly bells = signal<Record<string, Bell | null>>({});

  private readonly labels = signal<Partial<Record<Mood, string>>>({});
  /** Minhas fotos de humor. null: ainda não sei quais são. */
  private readonly photos = signal<Partial<Record<Mood, string>> | null>(null);
  /** No Firestore, por enquanto, só nome e foto dos 6 humores padrão. */
  readonly moodPrefs = computed<MoodPrefs>(() => ({ ...EMPTY_MOOD_PREFS, labels: this.labels(), photos: this.photos() ?? {} }));
  readonly canCustomizeMoods = false;
  readonly loading = computed(() => !this.answers()['connections']);
  readonly meReady = computed(() => this.answers()['status'] && this.answers()['connections']);
  readonly moodPhotosReady = computed(() => this.answers()['photos']);
  readonly requestsReady = computed(() => this.answers()['requestsIn'] && this.answers()['requestsOut']);
  readonly error = signal<string | null>(null);

  // ---------- estado derivado ----------
  readonly me = computed<MyDay>(() => ({ ...this.draft(), sharedAt: iso(this.myStatus()?.sharedAt) }));

  readonly people = computed<Person[]>(() => {
    const uid = this.uid;
    const conns = this.connections();
    const names = this.names();
    const statuses = this.statuses();
    const parts = this.partDocs();
    const answers = this.answers();
    const bells = this.bells();
    const wantsOf = (id: string, who: string) =>
      ({ ...parts[`${id}/${who}/wants`]?.values, ...parts[`${id}/${who}/intimate`]?.values }) as Record<string, number>;
    const factsOf = (id: string, who: string) => ({ ...parts[`${id}/${who}/facts`]?.values }) as Record<string, string>;
    const change = (kind: SavedChange['kind'], d: PartDoc | null | undefined): SavedChange[] =>
      d?.changed?.length ? [{ kind, at: iso(d.updatedAt), changed: kind === 'intimo' ? [] : d.changed }] : [];

    const connected = Object.entries(conns).map(([id, c]): Person => {
      const other = c.members.find((m) => m !== uid) ?? '';
      const st = statuses[other];
      const answered = (...keys: string[]) => keys.every((k) => answers[`${id}/${k}`] !== false);
      const both = (part: Part) => answered(`${other}/${part}`, `${uid}/${part}`);
      const ready = { name: answered('name'), status: answered('status'), wants: both('wants') && both('intimate'), facts: both('facts'), mural: answered('mural', 'friendMural'), bell: answered('bell') };
      return {
        id: other,
        name: names[other] ?? (ready.name ? 'Alguém' : '…'),
        relation: c.relation,
        confirmedByMe: !!c.confirmedBy[uid],
        confirmedByThem: !!c.confirmedBy[other],
        mood: st?.mood ?? null,
        moodPhoto: st?.photo ?? null,
        photo: this.faces()[other] ?? null,
        topic: st ? st.note || st.topics.join(', ') || null : null,
        when: iso(st?.sharedAt),
        theirWants: wantsOf(id, other),
        myWants: wantsOf(id, uid),
        theirFacts: factsOf(id, other),
        myFacts: factsOf(id, uid),
        changes: [
          ...change('quero', parts[`${id}/${other}/wants`]),
          ...change('intimo', parts[`${id}/${other}/intimate`]),
          ...change('coisinhas', parts[`${id}/${other}/facts`]),
        ],
        bell: bells[id] ?? null,
        ready,
      };
    });

    const pending = this.invites().map(({ code, data }): Person => ({
      id: code,
      inviteCode: code,
      name: data.label,
      relation: data.relation,
      pending: true,
      confirmedByMe: true,
      confirmedByThem: false,
      mood: null,
      moodPhoto: null,
      photo: null,
      topic: null,
      when: null,
      theirWants: {},
      myWants: {},
      theirFacts: {},
      myFacts: {},
      changes: [],
      ready: ALL_READY,
    }));

    return [...connected.sort((a, b) => a.name.localeCompare(b.name, 'pt-BR')), ...pending];
  });

  // ---------- ciclo de vida ----------
  async start(user: AuthUser): Promise<void> {
    if (this.uid === user.uid) return;
    this.stop();
    this.user = user;
    this.uid = user.uid;
    storage.remove(OLD_DRAFT_KEY);
    this.draft.set(storage.get(draftKey(this.uid), EMPTY_DRAFT));
    Object.keys(START_ANSWERS).forEach((k) => this.waitFor(k));

    const [sdk, db] = await Promise.all([import('firebase/firestore'), firestore()]);
    // Saiu da conta enquanto o banco abria.
    if (this.uid !== user.uid) return;
    this.sdk = sdk;
    this.db = db;
    this.profilePhotos = new ProfilePhotos(sdk, db, user.uid);
    const { doc, collection, query, where, orderBy, onSnapshot, getDoc, setDoc, serverTimestamp } = sdk;

    // Escuta antes de conferir o perfil: essa conferência espera a rede, e o que está no cache já pode aparecer.
    this.globalSubs.push(
      onSnapshot(doc(db, 'users', this.uid), (s) => this.labels.set((s.data()?.['moodLabels'] as Partial<Record<Mood, string>>) ?? {}), (e) => this.fail('perfil', e)),

      // Documentos à parte, e não no perfil: o perfil é lido por todo mundo conectado, inclusive quem não vê o meu humor.
      onSnapshot(collection(db, 'users', this.uid, 'moodPhotos'), WITH_METADATA, (snap) => {
        if (!isAnswer(snap) && !this.photos()) return;
        this.photos.set(Object.fromEntries(snap.docs.filter((d) => !isProfileDoc(d.id)).map((d) => [d.id, d.data()['photo'] as string])));
        this.myPhoto.set(this.profilePhotos.mine(snap.docs));
        this.answer('photos');
      }, (e) => this.fail('fotos dos humores', e, 'photos')),

      onSnapshot(doc(db, 'statuses', this.uid), WITH_METADATA, (s) => {
        const st = (s.data() as StatusDoc | undefined) ?? null;
        this.myStatus.set(st);
        // Primeira carga num aparelho novo: começa o rascunho a partir do que já foi compartilhado.
        if (st && this.draft().mood === null) {
          this.setDraft({ mood: st.mood, note: st.note, topics: st.topics, viewers: st.viewers, sharedAt: null });
        }
        if (isAnswer(s)) this.answer('status');
      }, (e) => this.fail('status', e, 'status')),

      // WITH_METADATA: avisa de novo quando o servidor confirma uma escrita local.
      onSnapshot(query(collection(db, 'connections'), where('members', 'array-contains', this.uid)), WITH_METADATA, (snap) => {
        const next: Record<string, ConnDoc> = {};
        const unconfirmed = new Set<string>();
        snap.forEach((d) => {
          if (d.metadata.hasPendingWrites) {
            // Conexão que acabei de criar: até o servidor confirmar, as regras negam ler os dados da outra pessoa.
            if (!this.connSubs.has(d.id)) return;
            unconfirmed.add(d.id);
          }
          next[d.id] = d.data() as ConnDoc;
        });
        this.syncConnectionListeners(next, unconfirmed);
        this.connections.set(next);
        if (isAnswer(snap)) this.answer('connections');
      }, (e) => this.fail('conexões', e, 'connections')),

      onSnapshot(
        query(collection(db, 'invites'), where('from', '==', this.uid), where('usedBy', '==', null), orderBy('createdAt', 'desc')),
        (snap) => this.invites.set(snap.docs.map((d) => ({ code: d.id, data: d.data() as InviteDoc }))),
        (e) => this.fail('convites', e),
      ),

      onSnapshot(
        query(collection(db, 'requests'), where('to', '==', this.uid)),
        WITH_METADATA,
        (snap) => {
          this.incomingRequestDocs.set(snap.docs.map((d) => ({ id: d.id, data: d.data() as RequestDoc })));
          if (isAnswer(snap)) this.answer('requestsIn');
        },
        (e) => this.fail('pedidos recebidos', e, 'requestsIn'),
      ),

      onSnapshot(
        query(collection(db, 'requests'), where('from', '==', this.uid)),
        WITH_METADATA,
        (snap) => {
          this.outgoingRequestDocs.set(snap.docs.map((d) => ({ id: d.id, data: d.data() as RequestDoc })));
          if (isAnswer(snap)) this.answer('requestsOut');
        },
        (e) => this.fail('pedidos enviados', e, 'requestsOut'),
      ),

      onSnapshot(
        collection(db, 'users', this.uid, 'blocks'),
        (snap) => this.blocked.set(
          snap.docs.map((d) => ({ id: d.id, name: (d.data()['name'] as string) || 'Alguém' })).sort((a, b) => a.name.localeCompare(b.name, 'pt-BR')),
        ),
        (e) => this.fail('bloqueios', e),
      ),
    );

    try {
      // Cria o perfil só no primeiro login, com o nome que a pessoa digitou no cadastro.
      const profileRef = doc(db, 'users', this.uid);
      const profile = await getDoc(profileRef);
      if (!profile.exists()) await setDoc(profileRef, { name: user.name.slice(0, 60), updatedAt: serverTimestamp() });
    } catch (e) {
      this.fail('Não deu pra carregar seu perfil', e);
    }
    try {
      // O @ vira uma chave pública (só @ → uid) pra qualquer pessoa logada achar quem convidar.
      await this.ensureUsername();
    } catch (e) {
      console.warn('[firestore] nome de usuário', e);
    }
  }

  /** Garante o mapa público `usernames/{@} → uid` do usuário logado. */
  private async ensureUsername(): Promise<void> {
    const username = normalizeUsername(this.user?.username ?? '');
    const { doc, getDoc, setDoc, serverTimestamp } = this.sdk;
    const ref = doc(this.db, 'usernames', username);
    const cur = await getDoc(ref);
    if (cur.exists()) return;
    try {
      await setDoc(ref, { uid: this.uid, updatedAt: serverTimestamp() });
    } catch {
      // Se outra aba criou o mesmo mapa ao mesmo tempo, tudo bem: já está lá.
    }
  }

  private toRequest(id: string, data: RequestDoc, incoming: boolean): ConnectionRequest {
    return {
      id,
      fromUid: data.from,
      fromName: data.fromName,
      fromUsername: data.fromUsername,
      toUid: data.to,
      toUsername: data.toUsername,
      relation: data.relation,
      createdAt: iso(data.createdAt),
      incoming,
    };
  }

  stop(): void {
    this.globalSubs.forEach((u) => u());
    this.connSubs.forEach((l) => l.forEach((u) => u()));
    this.intimateSubs.forEach((l) => l.forEach((u) => u()));
    this.friendSubs.forEach((u) => u());
    this.retryTimers.forEach(clearTimeout);
    this.answerTimers.forEach(clearTimeout);
    this.answerTimers.clear();
    this.answers.set(START_ANSWERS);
    this.globalSubs = [];
    this.connSubs.clear();
    this.intimateSubs.clear();
    this.friendSubs.clear();
    this.openedMurals.clear();
    this.erasing.clear();
    this.retryTimers = [];
    this.uid = '';
    this.user = null;
    this.draft.set(EMPTY_DRAFT);
    this.myStatus.set(null);
    this.connections.set({});
    this.names.set({});
    this.statuses.set({});
    this.faces.set({});
    this.faceVersions.clear();
    this.myPhoto.set(null);
    this.partDocs.set({});
    this.invites.set([]);
    this.incomingRequestDocs.set([]);
    this.outgoingRequestDocs.set([]);
    this.blocked.set([]);
    this.coupleMurals.set({});
    this.friendMurals.set({});
    this.bells.set({});
    this.labels.set({});
    this.photos.set(null);
  }

  // ---------- o que já respondeu ----------
  /** Passa a esperar uma resposta, por tempo limitado: sem internet ela pode não vir, e o esqueleto não pode ficar preso. */
  private waitFor(key: string): void {
    this.answers.update((a) => ({ ...a, [key]: false }));
    const wait = navigator.onLine === false ? ANSWER_WAIT_OFFLINE_MS : ANSWER_WAIT_MS;
    clearTimeout(this.answerTimers.get(key));
    this.answerTimers.set(key, setTimeout(() => this.answer(key), wait));
  }

  private answer(key: string): void {
    clearTimeout(this.answerTimers.get(key));
    this.answerTimers.delete(key);
    // Chave que já saiu (conexão desfeita) não volta.
    if (this.answers()[key] === false) this.answers.update((a) => ({ ...a, [key]: true }));
  }

  private forgetAnswers(match: (key: string) => boolean): void {
    for (const [key, timer] of this.answerTimers) {
      if (!match(key)) continue;
      clearTimeout(timer);
      this.answerTimers.delete(key);
    }
    this.answers.update((a) => Object.fromEntries(Object.entries(a).filter(([k]) => !match(k))));
  }

  // ---------- listeners por conexão ----------
  private syncConnectionListeners(next: Record<string, ConnDoc>, unconfirmed: ReadonlySet<string>): void {
    for (const [id, subs] of this.connSubs) {
      if (!next[id]) {
        subs.forEach((u) => u());
        this.connSubs.delete(id);
        this.closeIntimate(id);
        this.closeFriendMural(id);
        this.dropFace(this.connections()[id]?.members.find((m) => m !== this.uid));
        this.forgetAnswers((k) => k.startsWith(`${id}/`));
      }
    }
    for (const [id, c] of Object.entries(next)) {
      const other = c.members.find((m) => m !== this.uid)!;
      if (!this.connSubs.has(id)) this.connSubs.set(id, this.openConnection(id, other));
      const confirmed = c.members.every((m) => c.confirmedBy[m]);
      const open = c.relation === 'namoro' && confirmed;
      // Só abre depois da confirmação do servidor; antes disso as regras negariam e os listeners morreriam.
      if (open && !unconfirmed.has(id) && !this.intimateSubs.has(id)) this.intimateSubs.set(id, this.openIntimate(id, other));
      if (!open) this.closeIntimate(id);
      if (confirmed && !unconfirmed.has(id) && !this.friendSubs.has(id)) this.openFriendMural(id, other);
      if (!confirmed) this.closeFriendMural(id);
    }
  }

  private openConnection(id: string, other: string): Unsub[] {
    const { doc, onSnapshot } = this.sdk;
    const nameKey = `${id}/name`;
    this.waitFor(nameKey);
    return [
      onSnapshot(doc(this.db, 'users', other), WITH_METADATA, (s) => {
        const name = s.data()?.['name'] as string | undefined;
        if (name) this.names.update((n) => ({ ...n, [other]: name }));
        if (isAnswer(s)) this.answer(nameKey);
        if (name) void this.loadFace(other, iso(s.data()?.['updatedAt'] as FS.Timestamp | undefined) ?? 'sem hora');
      }, () => this.answer(nameKey)),
      this.watchStatus(id, other),
      this.watchPart(id, other, 'wants'),
      this.watchPart(id, this.uid, 'wants'),
    ];
  }

  /** A foto de perfil dela, uma vez só; de novo, só quando a hora do perfil muda. É extra: sem ela, fica a inicial. */
  private async loadFace(other: string, version: string): Promise<void> {
    if (this.faceVersions.get(other) === version) return;
    this.faceVersions.set(other, version);
    const current = () => this.faceVersions.get(other) === version;
    try {
      const photo = await this.profilePhotos.load(other, version);
      if (current()) this.faces.update((f) => ({ ...f, [other]: photo }));
    } catch {
      // Sem internet, ou sem acesso: o próximo aviso do perfil dela tenta de novo.
      if (current()) this.faceVersions.delete(other);
    }
  }

  private dropFace(other: string | undefined): void {
    if (!other) return;
    this.faceVersions.delete(other);
    this.faces.update((f) => Object.fromEntries(Object.entries(f).filter(([k]) => k !== other)));
  }

  /** Status do outro: se negar acesso (não sou viewer), esconde e tenta de novo depois. */
  private watchStatus(id: string, other: string): Unsub {
    const { doc, onSnapshot } = this.sdk;
    const key = `${id}/status`;
    let unsub: Unsub = () => {};
    let alive = true;
    const listen = () => {
      unsub = onSnapshot(
        doc(this.db, 'statuses', other),
        WITH_METADATA,
        (s) => {
          this.statuses.update((m) => ({ ...m, [other]: (s.data() as StatusDoc | undefined) ?? null }));
          if (isAnswer(s)) this.answer(key);
        },
        () => {
          this.statuses.update((m) => ({ ...m, [other]: null }));
          // Igual a quem não marcou: a tela não pode mostrar que não tenho acesso.
          this.answer(key);
          if (alive) this.retryTimers.push(setTimeout(() => alive && listen(), RETRY_MS));
        },
      );
    };
    this.waitFor(key);
    listen();
    return () => {
      alive = false;
      unsub();
    };
  }

  private watchPart(connId: string, uid: string, part: Part): Unsub {
    const { doc, onSnapshot } = this.sdk;
    const key = `${connId}/${uid}/${part}`;
    this.waitFor(key);
    return onSnapshot(
      doc(this.db, 'connections', connId, part, uid),
      WITH_METADATA,
      (s) => {
        this.partDocs.update((w) => ({ ...w, [key]: (s.data() as PartDoc | undefined) ?? null }));
        if (isAnswer(s)) this.answer(key);
      },
      () => {
        this.partDocs.update((w) => ({ ...w, [key]: null }));
        this.answer(key);
      },
    );
  }

  private openIntimate(id: string, other: string): Unsub[] {
    return [
      this.watchPart(id, other, 'intimate'), this.watchPart(id, this.uid, 'intimate'),
      this.watchPart(id, other, 'facts'), this.watchPart(id, this.uid, 'facts'),
      this.watchMural(id, other),
      this.watchBell(id),
    ];
  }

  /** O meu sininho com essa pessoa. Só no celular: no site não tem widget pra conferir. */
  private watchBell(connId: string): Unsub {
    if (!Capacitor.isNativePlatform()) return () => {};
    const { doc, onSnapshot, setDoc } = this.sdk;
    const key = `${connId}/bell`;
    const ref = doc(this.db, 'connections', connId, 'bell', this.uid);
    const show = (bell: Bell | null) => this.bells.update((m) => ({ ...m, [connId]: bell }));
    const none = () => {
      show(null);
      this.answer(key);
    };
    let address = '';
    let created = false;
    let stopBell: Unsub = () => {};
    this.waitFor(key);
    const stopAddress = onSnapshot(ref, WITH_METADATA, (s) => {
      const next = (s.data()?.['address'] as string | undefined) ?? '';
      if (next && next === address) return;
      stopBell();
      if (next) {
        address = next;
        stopBell = onSnapshot(doc(this.db, 'bells', next), WITH_METADATA, (b) => {
          show({ url: documentUrl(`bells/${next}`), at: iso(b.data()?.['at'] as FS.Timestamp | undefined) });
          if (isAnswer(b)) this.answer(key);
        }, none);
      } else if (created || address) {
        // Recusado, ou apagado por quem está desfazendo a conexão: criar de novo aqui deixaria lixo pra trás.
        none();
      } else if (!s.metadata.fromCache) {
        created = true;
        setDoc(ref, { address: newBellAddress() }).catch(none);
      }
    }, none);
    return () => {
      stopAddress();
      stopBell();
    };
  }

  /**
   * Toca o sininho de quem recebeu: o widget dela avisa que tem novidade, sem dizer qual. É um extra, então vai
   * à parte do envio: uma falha aqui não pode impedir o recado de sair.
   */
  private async ring(personId: string): Promise<void> {
    const { doc, getDoc, setDoc, serverTimestamp } = this.sdk;
    try {
      // Sem endereço, a pessoa só usa o site.
      const address = (await getDoc(doc(this.db, 'connections', pairId(this.uid, personId), 'bell', personId))).data()?.['address'] as string | undefined;
      if (address) await setDoc(doc(this.db, 'bells', address), { at: serverTimestamp() });
    } catch {
      // Sem registrar: o erro do Firestore poderia levar o endereço junto.
    }
  }

  /** Apaga a hora dos dois sininhos. Antes de desfazer a conexão, que leva os endereços junto: depois, ninguém mais lê. */
  private async clearBells(connId: string, other: string): Promise<void> {
    const { doc, getDoc, writeBatch } = this.sdk;
    try {
      const batch = writeBatch(this.db);
      for (const uid of [this.uid, other]) {
        const address = (await getDoc(doc(this.db, 'connections', connId, 'bell', uid))).data()?.['address'] as string | undefined;
        if (address) batch.delete(doc(this.db, 'bells', address));
      }
      await batch.commit();
    } catch {
      // Sobra só uma hora solta, num endereço que ninguém mais usa.
    }
  }

  /** Onde moram os recados: os do namoro e os da amizade ficam separados, e as regras de cada um também. */
  private muralCol(connId: string, friend: boolean): FS.CollectionReference {
    const { collection } = this.sdk;
    return friend ? collection(this.db, 'connections', connId, 'friendship', 'wall', 'mural') : collection(this.db, 'connections', connId, 'mural');
  }

  /** Mural do casal: os recados mais novos, em tempo real. Abre e fecha junto com a parte íntima. */
  private watchMural(connId: string, other: string): Unsub {
    const { query, orderBy, limit } = this.sdk;
    return this.watchNotes(`${connId}/mural`, other, false, query(this.muralCol(connId, false), orderBy('createdAt', 'desc'), limit(MURAL_PAGE)));
  }

  /**
   * Mural da amizade. Quem tem muitos amigos não paga por todos a cada abertura: até a tela da pessoa abrir, vêm só
   * os recados da última semana, que é o que as Novidades mostram.
   */
  private openFriendMural(connId: string, other: string): void {
    const { query, where, orderBy, limit, Timestamp } = this.sdk;
    this.friendSubs.get(connId)?.();
    const col = this.muralCol(connId, true);
    const newest = [orderBy('createdAt', 'desc'), limit(MURAL_PAGE)];
    const notes = this.openedMurals.has(other)
      ? query(col, ...newest)
      : query(col, where('createdAt', '>=', Timestamp.fromMillis(Date.now() - FEED_MAX_AGE_MS)), ...newest);
    this.friendSubs.set(connId, this.watchNotes(`${connId}/friendMural`, other, true, notes));
  }

  openMural(personId: string): void {
    if (this.openedMurals.has(personId)) return;
    this.openedMurals.add(personId);
    const connId = pairId(this.uid, personId);
    // Sem conexão ainda, ela já abre por inteiro quando chegar.
    if (this.friendSubs.has(connId)) this.openFriendMural(connId, personId);
  }

  private watchNotes(key: string, other: string, friend: boolean, notes: FS.Query): Unsub {
    const { onSnapshot, deleteDoc } = this.sdk;
    const murals = friend ? this.friendMurals : this.coupleMurals;
    this.waitFor(key);
    return onSnapshot(
      notes,
      WITH_METADATA,
      (snap) => {
        const posts = snap.docs.flatMap((d): MuralPost[] => {
          // Recado recém-postado ainda sem a hora do servidor: usa a estimativa local.
          const data = d.data({ serverTimestamps: 'estimate' }) as MuralDoc;
          // Desenho vale 30 dias: some da tela e, no primeiro app que o vir, do banco.
          if (data.drawing && drawingExpired(iso(data.createdAt))) {
            // Uma tentativa por desenho: com o relógio do aparelho adiantado o banco recusa, e o recado volta pra cá.
            if (!snap.metadata.fromCache && !this.erasing.has(d.id)) {
              this.erasing.add(d.id);
              void deleteDoc(d.ref).catch(() => {});
            }
            return [];
          }
          return [{ id: d.id, text: data.text, mine: data.author === this.uid, createdAt: iso(data.createdAt), ...(friend ? { friend } : {}),
            ...(data.photo ? { photo: data.photo } : {}), ...(data.emoji ? { emoji: data.emoji } : {}), ...(isDrawing(data.drawing) ? { drawing: data.drawing } : {}), ...(data.reaction ? { reaction: data.reaction } : {}),
          }];
        });
        murals.update((m) => ({ ...m, [other]: posts }));
        if (isAnswer(snap)) this.answer(key);
      },
      () => {
        this.dropMural(murals, other);
        this.answer(key);
      },
    );
  }

  private dropMural(murals: WritableSignal<Record<string, MuralPost[]>>, other: string | undefined): void {
    murals.update((m) => Object.fromEntries(Object.entries(m).filter(([k]) => k !== other)));
  }

  private closeFriendMural(id: string): void {
    this.friendSubs.get(id)?.();
    this.friendSubs.delete(id);
    this.dropMural(this.friendMurals, this.connections()[id]?.members.find((m) => m !== this.uid));
    this.forgetAnswers((k) => k === `${id}/friendMural`);
  }

  private closeIntimate(id: string): void {
    this.intimateSubs.get(id)?.forEach((u) => u());
    this.intimateSubs.delete(id);
    this.dropMural(this.coupleMurals, this.connections()[id]?.members.find((m) => m !== this.uid));
    this.bells.update((m) => Object.fromEntries(Object.entries(m).filter(([k]) => k !== id)));
    // Some da memória também, não só da tela.
    this.partDocs.update((w) => Object.fromEntries(Object.entries(w).filter(([k]) => !k.startsWith(`${id}/`) || k.endsWith('/wants'))));
    this.forgetAnswers((k) => k.startsWith(`${id}/`) && /\/(intimate|facts|mural|bell)$/.test(k));
  }

  // ---------- escrita ----------
  private setDraft(d: MyDay): void {
    this.draft.set(d);
    if (this.uid) storage.set(draftKey(this.uid), d);
  }

  updateDraft(patch: Partial<Omit<MyDay, 'sharedAt'>>): void {
    this.setDraft({ ...this.draft(), ...patch });
  }

  async shareMood(): Promise<void> {
    const d = this.draft();
    if (!d.mood) return;
    const connected = new Set(this.people().filter((p) => !p.pending).map((p) => p.id));
    const viewers = d.viewers.filter((v) => connected.has(v)).slice(0, 50);
    const { doc, setDoc, serverTimestamp } = this.sdk;
    const photo = await this.photoOf(d.mood);
    const sent = setDoc(doc(this.db, 'statuses', this.uid), {
      mood: d.mood,
      note: d.note.slice(0, 280),
      topics: d.topics.slice(0, 10),
      viewers,
      sharedAt: serverTimestamp(),
      ...(photo ? { photo } : {}),
    });
    // Só pra quem pode ver: tocar pros outros contaria que existe um humor escondido.
    for (const p of this.people()) if (!p.pending && intimateOpen(p) && viewers.includes(p.id)) void this.ring(p.id);
    await sent;
  }

  /** A minha foto desse humor. Se as fotos ainda não chegaram, busca: senão o humor iria sem ela. */
  private async photoOf(mood: Mood): Promise<string | undefined> {
    const known = this.photos();
    if (known) return known[mood];
    const { doc, getDoc } = this.sdk;
    const s = await getDoc(doc(this.db, 'users', this.uid, 'moodPhotos', mood)).catch(() => null);
    return s?.data()?.['photo'] as string | undefined;
  }

  async saveChanges(personId: string, changes: PersonChanges): Promise<'saved' | 'queued'> {
    const p = this.people().find((x) => x.id === personId);
    if (!p || p.pending) throw new Error('Vocês ainda não estão conectados.');
    const connId = pairId(this.uid, personId);
    const { doc, writeBatch, serverTimestamp, deleteField } = this.sdk;
    const batch = writeBatch(this.db);
    let dirty = false;
    // Junta só o que mudou ao que já está no servidor (merge): o app pode ainda não ter carregado o resto,
    // e `ready` não garante isso. As chaves que só valem em outra relação saem.
    const write = (part: Part, allowed: string[], known: string[], next: Record<string, number | string>) => {
      const changed = allowed.filter((k) => k in next);
      if (!changed.length) return;
      // Documento que não existe não tem o que apagar, e as regras recusam um sem `values`.
      if (this.partDocs()[`${connId}/${this.uid}/${part}`] === null && changed.every((k) => next[k] === '')) return;
      const erased = [...known.filter((k) => !allowed.includes(k)), ...changed.filter((k) => next[k] === '')];
      batch.set(doc(this.db, 'connections', connId, part, this.uid), {
        values: { ...Object.fromEntries(changed.map((k) => [k, next[k]])), ...Object.fromEntries(erased.map((k) => [k, deleteField()])) },
        // Coisinha apagada não é novidade.
        changed: changed.filter((k) => next[k] !== ''),
        updatedAt: serverTimestamp(),
      }, { merge: true });
      dirty = true;
    };

    const open = intimateOpen(p);
    const wants = Object.fromEntries(Object.entries(changes.wants).map(([k, v]) => [k, Math.round(v)]));
    const ids = (relations: Relation[], intimate: boolean) =>
      relations.flatMap((r) => WANTS[r].filter((w) => !!w.intimate === intimate).map((w) => w.id));
    const all = Object.keys(WANTS) as Relation[];
    write('wants', ids([p.relation], false), ids(all, false), wants);
    if (open) {
      write('intimate', ids([p.relation], true), ids(all, true), wants);
      const facts = FACTS.map((f) => f.id);
      write('facts', facts, facts, Object.fromEntries(Object.entries(changes.facts).map(([k, v]) => [k, v.trim().slice(0, FACT_MAX)])));
    }
    if (!dirty) return 'saved';

    const done = batch.commit();
    // Sem internet o Firestore guarda e envia depois, mas a promessa só resolve lá: não dá pra esperar.
    // Wi-Fi ligado sem internet não aparece em onLine, por isso o limite de tempo.
    const wait = navigator.onLine === false ? 0 : SAVE_WAIT_MS;
    const late = new Promise<'queued'>((r) => setTimeout(() => r('queued'), wait));
    const result = await Promise.race([done.then(() => 'saved' as const), late]);
    if (result === 'queued') done.catch((e) => this.fail('Não deu pra salvar', e));
    return result;
  }

  async renameMood(id: Mood, label: string): Promise<void> {
    const { doc, setDoc, serverTimestamp } = this.sdk;
    await setDoc(doc(this.db, 'users', this.uid), { moodLabels: { [id]: label.trim().slice(0, 30) }, updatedAt: serverTimestamp() }, { merge: true });
  }

  async setMoodPhoto(id: Mood, photo: string | null): Promise<void> {
    if (photo !== null && !isMoodPhoto(photo)) throw new Error('Não deu pra usar essa foto. Tenta outra?');
    const { doc, getDoc, writeBatch, serverTimestamp, deleteField } = this.sdk;
    const mine = doc(this.db, 'users', this.uid, 'moodPhotos', id);
    const status = doc(this.db, 'statuses', this.uid);
    // Sem saber o que eu compartilhei, tirar a foto daqui poderia deixar a cópia à vista dos outros.
    const shared = this.myStatus() ?? ((await getDoc(status)).data() as StatusDoc | undefined);
    const batch = writeBatch(this.db);
    if (photo) batch.set(mine, { photo, updatedAt: serverTimestamp() });
    else batch.delete(mine);
    if (shared?.mood === id) batch.update(status, { photo: photo ?? deleteField() });
    await batch.commit();
  }

  async setMyPhoto(photo: string | null): Promise<void> {
    if (photo !== null && !isProfilePhoto(photo)) throw new Error('Não deu pra usar essa foto. Tenta outra?');
    await this.profilePhotos.save(photo);
  }

  // Humores novos ainda não existem no Firestore (regras só aceitam os 6 padrão).
  async addMood(): Promise<Mood> {
    throw new Error('Humores novos ainda não funcionam com o Firebase.');
  }

  async removeMood(): Promise<void> {
    throw new Error('Humores novos ainda não funcionam com o Firebase.');
  }

  // ---------- mural ----------
  async postToMural(personId: string, text: string, photo?: string | null, emoji?: string | null, drawing?: string | null): Promise<void> {
    const clean = text.trim().slice(0, MURAL_MAX_TEXT);
    const pic = isMuralPhoto(photo) ? photo : undefined;
    const emo = isMuralEmoji(emoji) ? emoji : undefined;
    const art = isDrawing(drawing) ? drawing : undefined;
    if (!clean && !pic && !emo && !art) return;
    const { addDoc, serverTimestamp } = this.sdk;
    const connId = pairId(this.uid, personId);
    const friend = this.connections()[connId]?.relation === 'amizade';
    const sent = addDoc(this.muralCol(connId, friend), {
      author: this.uid,
      text: clean,
      ...(pic ? { photo: pic } : {}),
      ...(emo ? { emoji: emo } : {}),
      ...(art ? { drawing: art } : {}),
      createdAt: serverTimestamp(),
    });
    // O sininho avisa o widget, que é só do casal.
    if (!friend) void this.ring(personId);
    await sent;
  }

  /** No namoro o mural pode ter também recados de quando era amizade. */
  private noteRef(personId: string, postId: string): FS.DocumentReference {
    const friend = !!this.friendMurals()[personId]?.some((n) => n.id === postId);
    return this.sdk.doc(this.muralCol(pairId(this.uid, personId), friend), postId);
  }

  /** As regras só deixam mexer no campo reaction, e só no recado da outra pessoa. */
  async reactToMuralPost(personId: string, postId: string, emoji: string | null): Promise<void> {
    const { updateDoc, deleteField } = this.sdk;
    await updateDoc(this.noteRef(personId, postId), {
      reaction: isMuralEmoji(emoji) ? emoji : deleteField(),
    });
  }

  async deleteMuralPost(personId: string, postId: string): Promise<void> {
    await this.sdk.deleteDoc(this.noteRef(personId, postId));
  }

  /** Apaga os meus recados dessa conexão, os do namoro e os da amizade (as regras sempre deixam o autor ler e apagar os seus). */
  private async deleteMyMuralPosts(connId: string): Promise<void> {
    const { query, where, getDocs, writeBatch } = this.sdk;
    const found = await Promise.all([false, true].map((friend) => getDocs(query(this.muralCol(connId, friend), where('author', '==', this.uid)))));
    const mine = found.flatMap((s) => s.docs);
    // Um batch aceita até 500 escritas.
    for (let i = 0; i < mine.length; i += 400) {
      const batch = writeBatch(this.db);
      mine.slice(i, i + 400).forEach((d) => batch.delete(d.ref));
      await batch.commit();
    }
  }

  // ---------- convites ----------
  createInvite(label: string, relation: Relation): { code: string; saved: Promise<void> } {
    const code = newInviteCode();
    const { doc, setDoc, serverTimestamp, Timestamp } = this.sdk;
    const saved = setDoc(doc(this.db, 'invites', code), {
      from: this.uid,
      fromName: (this.user?.name ?? 'Alguém').slice(0, 60),
      label: label.slice(0, 60),
      relation,
      createdAt: serverTimestamp(),
      expiresAt: Timestamp.fromMillis(Date.now() + INVITE_TTL_MS),
      usedBy: null,
    });
    return { code, saved };
  }

  async readInvite(code: string): Promise<InvitePreview | null> {
    const { doc, getDoc } = this.sdk;
    const s = await getDoc(doc(this.db, 'invites', code));
    if (!s.exists()) return null;
    const d = s.data() as InviteDoc;
    const mine = d.from === this.uid;
    return {
      code,
      fromName: d.fromName,
      relation: d.relation,
      expired: d.expiresAt.toMillis() < Date.now(),
      used: d.usedBy !== null,
      mine,
      from: d.from,
      // Conexão que não existe também é recusada pelas regras: vale como "não".
      connected: !mine && await getDoc(doc(this.db, 'connections', pairId(this.uid, d.from))).then((c) => c.exists(), () => false),
    };
  }

  async acceptInvite(code: string): Promise<string> {
    const { doc, getDoc, writeBatch, serverTimestamp } = this.sdk;
    const inviteRef = doc(this.db, 'invites', code);
    const s = await getDoc(inviteRef);
    if (!s.exists()) throw new Error('Convite não encontrado');
    const inv = s.data() as InviteDoc;
    if (inv.from === this.uid) throw new Error('Esse convite é seu');
    if (inv.usedBy) throw new Error('Esse convite já foi usado');
    if (inv.expiresAt.toMillis() < Date.now()) throw new Error('Esse convite expirou');
    if (this.blocked().some((b) => b.id === inv.from)) throw new Error('Você bloqueou essa pessoa. Pra aceitar, desbloqueie em Perfil.');

    // Os dois writes vão juntos: as regras checam um contra o outro (getAfter / existsAfter).
    const batch = writeBatch(this.db);
    batch.set(doc(this.db, 'connections', pairId(this.uid, inv.from)), {
      members: [this.uid, inv.from],
      relation: inv.relation,
      confirmedBy: { [this.uid]: true, [inv.from]: true },
      inviteCode: code,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.update(inviteRef, { usedBy: this.uid });
    try {
      await batch.commit();
    } catch {
      // Pode ser bloqueio do outro lado: a mensagem não conta isso.
      throw new Error('Não deu pra aceitar esse convite. Pede um link novo?');
    }
    return inv.from;
  }

  async cancelInvite(code: string): Promise<void> {
    const { doc, deleteDoc } = this.sdk;
    await deleteDoc(doc(this.db, 'invites', code));
  }

  // ---------- pedidos de conexão pelo @ ----------
  async sendConnectionRequest(rawUsername: string, relation: Relation): Promise<void> {
    const username = normalizeUsername(rawUsername);
    const me = this.user;
    if (!me || !this.uid) throw new Error('Entre na sua conta pra enviar um pedido.');
    if (username === normalizeUsername(me.username)) throw new Error('Você não pode adicionar você mesmo.');
    const { doc, getDoc, setDoc, serverTimestamp } = this.sdk;
    const uname = await getDoc(doc(this.db, 'usernames', username));
    const target = uname.exists() ? (uname.data()['uid'] as string | undefined) : undefined;
    if (!target) throw new Error(`Não achei ninguém com @${username}. Confere o @?`);
    if (target === this.uid) throw new Error('Você não pode adicionar você mesmo.');
    if (this.blocked().some((b) => b.id === target)) throw new Error(`Você bloqueou @${username}. Pra adicionar, desbloqueie no Perfil.`);
    const id = pairId(this.uid, target);
    if (this.connections()[id]) throw new Error(`Você e @${username} já estão conectados.`);
    if (this.incomingRequests().some((r) => r.fromUid === target) || this.outgoingRequests().some((r) => r.toUid === target)) {
      throw new Error(`Já existe um pedido entre vocês. Confere em Pessoas.`);
    }
    try {
      // Sem ler o pedido antes: as regras negam a leitura de um pedido que ainda não existe.
      // Se ele já existir, este set vira update e as regras recusam.
      await setDoc(doc(this.db, 'requests', id), {
        from: this.uid,
        to: target,
        fromName: (me.name || 'Alguém').slice(0, 60),
        fromUsername: me.username,
        toUsername: username,
        relation,
        createdAt: serverTimestamp(),
      });
    } catch (e) {
      if ((e as { code?: string }).code === 'permission-denied') {
        throw new Error('Não deu pra enviar. Talvez já exista um pedido ou uma conexão entre vocês.');
      }
      throw new Error('Não deu pra enviar o pedido agora. Tenta de novo?');
    }
  }

  async acceptConnectionRequest(requestId: string): Promise<void> {
    const req = this.incomingRequests().find((r) => r.id === requestId);
    if (!req) throw new Error('Esse pedido não existe mais.');
    const { doc, writeBatch, serverTimestamp } = this.sdk;
    const batch = writeBatch(this.db);
    batch.set(doc(this.db, 'connections', requestId), {
      members: [req.fromUid, req.toUid],
      relation: req.relation,
      confirmedBy: { [req.fromUid]: true, [req.toUid]: true },
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.delete(doc(this.db, 'requests', requestId));
    try {
      await batch.commit();
    } catch {
      throw new Error('Não deu pra aceitar. Talvez a conexão já exista.');
    }
  }

  async declineConnectionRequest(requestId: string): Promise<void> {
    const { doc, deleteDoc } = this.sdk;
    await deleteDoc(doc(this.db, 'requests', requestId));
  }

  async cancelConnectionRequest(requestId: string): Promise<void> {
    const { doc, deleteDoc } = this.sdk;
    await deleteDoc(doc(this.db, 'requests', requestId));
  }

  // ---------- relação ----------
  async proposeRelation(personId: string, relation: Relation): Promise<void> {
    const { doc, updateDoc, serverTimestamp } = this.sdk;
    await updateDoc(doc(this.db, 'connections', pairId(this.uid, personId)), {
      relation,
      confirmedBy: { [this.uid]: true },
      updatedAt: serverTimestamp(),
    });
  }

  async setMyConfirmation(personId: string, confirmed: boolean): Promise<void> {
    const { doc, updateDoc, serverTimestamp, deleteField } = this.sdk;
    await updateDoc(doc(this.db, 'connections', pairId(this.uid, personId)), {
      [`confirmedBy.${this.uid}`]: confirmed ? true : deleteField(),
      updatedAt: serverTimestamp(),
    });
  }

  async disconnect(personId: string): Promise<void> {
    const { writeBatch } = this.sdk;
    await this.clearMyMural(pairId(this.uid, personId));
    await this.clearBells(pairId(this.uid, personId), personId);
    const batch = writeBatch(this.db);
    this.addConnectionRemoval(batch, personId);
    await batch.commit();
    await this.dropViewer(personId);
  }

  /** Desfaz a conexão e limpa as barrinhas, as coisinhas e o endereço do sininho dos dois. As regras exigem que vá tudo no mesmo batch. */
  private addConnectionRemoval(batch: FS.WriteBatch, other: string): void {
    const { doc } = this.sdk;
    const connId = pairId(this.uid, other);
    for (const part of [...PARTS, 'bell']) {
      for (const uid of [this.uid, other]) batch.delete(doc(this.db, 'connections', connId, part, uid));
    }
    batch.delete(doc(this.db, 'connections', connId));
  }

  /** Se falhar, não impede de desfazer a conexão (ou bloquear): só eu ainda leio esses recados. */
  private async clearMyMural(connId: string): Promise<void> {
    await this.deleteMyMuralPosts(connId).catch((e) => console.warn('[firestore] limpar mural', e));
  }

  private async dropViewer(personId: string): Promise<void> {
    const { doc, updateDoc, arrayRemove } = this.sdk;
    // Tira a pessoa da lista de quem vê meu humor (as regras já bloqueiam, isso é limpeza).
    if (this.myStatus()) {
      await updateDoc(doc(this.db, 'statuses', this.uid), { viewers: arrayRemove(personId) }).catch(() => {});
    }
    this.updateDraft({ viewers: this.draft().viewers.filter((v) => v !== personId) });
  }

  // ---------- bloquear e denunciar ----------
  async blockPerson(personId: string, name: string): Promise<void> {
    const { doc, writeBatch, serverTimestamp } = this.sdk;
    const id = pairId(this.uid, personId);
    const connected = !!this.connections()[id];
    const requested = [...this.incomingRequestDocs(), ...this.outgoingRequestDocs()].some((r) => r.id === id);
    if (connected) {
      await this.clearMyMural(id);
      await this.clearBells(id, personId);
    }
    const batch = writeBatch(this.db);
    batch.set(doc(this.db, 'users', this.uid, 'blocks', personId), { name: name.slice(0, 90), createdAt: serverTimestamp() });
    if (connected) this.addConnectionRemoval(batch, personId);
    if (requested) batch.delete(doc(this.db, 'requests', id));
    await batch.commit();
    if (connected) await this.dropViewer(personId);
  }

  async unblockPerson(personId: string): Promise<void> {
    const { doc, deleteDoc } = this.sdk;
    await deleteDoc(doc(this.db, 'users', this.uid, 'blocks', personId));
  }

  async report(r: ReportInput): Promise<void> {
    const { doc, collection, addDoc, getDoc, serverTimestamp } = this.sdk;
    // A cópia do recado sai direto do banco: as regras conferem se é igual ao original.
    const post = r.postId ? await getDoc(this.noteRef(r.personId, r.postId)) : null;
    if (post && !post.exists()) throw new Error('Esse recado já foi apagado. Dá pra denunciar a pessoa.');
    // Denúncia da pessoa: se eu vejo foto no humor ou no perfil dela, vai junto. Ela pode trocar a foto depois.
    const status = r.postId ? null : await getDoc(doc(this.db, 'statuses', r.personId)).catch(() => null);
    const moodPhoto = status?.data()?.['photo'] as string | undefined;
    const profilePhoto = r.postId ? null : await this.profilePhotos.current(r.personId);
    await addDoc(collection(this.db, 'reports'), {
      from: this.uid,
      against: r.personId,
      againstName: r.personName.slice(0, 90),
      reason: r.reason,
      details: r.details.trim().slice(0, REPORT_MAX_DETAILS),
      ...(post ? { postId: post.id, post: post.data() } : {}),
      ...(moodPhoto ? { moodPhoto } : {}),
      ...(profilePhoto ? { profilePhoto } : {}),
      createdAt: serverTimestamp(),
    });
  }

  // ---------- excluir conta ----------
  async deleteMyData(): Promise<void> {
    const uid = this.user?.uid;
    if (!uid) throw new Error('Entre na sua conta primeiro.');
    const username = this.user!.username;
    // Para de escutar antes, pra tela não reagir a cada pedaço que some. O uid volta só pra usar os helpers.
    this.stop();
    this.uid = uid;
    const { doc, collection, collectionGroup, query, where, getDoc, getDocsFromServer, deleteDoc, writeBatch } = this.sdk;
    const db = this.db;
    const mine = (name: string, field: string) => getDocsFromServer(query(collection(db, name), where(field, '==', uid)));
    try {
      // Os recados primeiro: inclui os de conexões que a outra pessoa já desfez.
      const posts = await getDocsFromServer(query(collectionGroup(db, 'mural'), where('author', '==', uid)));
      const [sent, received, invites, blocks, photos] = await Promise.all([
        mine('requests', 'from'), mine('requests', 'to'), mine('invites', 'from'), getDocsFromServer(collection(db, 'users', uid, 'blocks')),
        getDocsFromServer(collection(db, 'users', uid, 'moodPhotos')),
      ]);
      const refs = [posts, sent, received, invites, blocks, photos].flatMap((s) => s.docs.map((d) => d.ref));
      for (let i = 0; i < refs.length; i += 400) {
        const batch = writeBatch(db);
        refs.slice(i, i + 400).forEach((ref) => batch.delete(ref));
        await batch.commit();
      }
      const conns = await getDocsFromServer(query(collection(db, 'connections'), where('members', 'array-contains', uid)));
      for (const c of conns.docs) {
        const other = (c.data() as ConnDoc).members.find((m) => m !== uid)!;
        await this.clearBells(c.id, other);
        const batch = writeBatch(db);
        this.addConnectionRemoval(batch, other);
        await batch.commit();
      }
      await deleteDoc(doc(db, 'statuses', uid));
      const unameRef = doc(db, 'usernames', username);
      const uname = await getDoc(unameRef);
      if (uname.exists() && uname.data()['uid'] === uid) await deleteDoc(unameRef);
      await deleteDoc(doc(db, 'users', uid));
      storage.remove(draftKey(uid));
      this.profilePhotos.forget();
    } finally {
      this.uid = '';
    }
  }

  async forgetDevice(): Promise<void> {
    this.stop();
    await eraseLocalFirestore();
  }

  /** Erro também é resposta (`key`): a tela segue em vez de ficar no esqueleto. */
  private fail(what: string, e: unknown, key?: string): void {
    if (key) this.answer(key);
    console.warn(`[firestore] ${what}`, e);
    this.error.set(what);
  }
}
