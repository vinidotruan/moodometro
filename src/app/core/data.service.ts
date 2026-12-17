import { computed, effect, inject, Injectable, untracked } from '@angular/core';
import { FeedItem, Mood, MOODS, MoodDef, moodDef, Relation, spotifyTrackId } from '../../lib/ui';
import { AuthService } from './auth/auth.service';
import type { AuthUser } from './auth/auth.types';
import { FirestoreBackend } from './backend/firestore-backend';
import { LocalBackend } from './backend/local-backend';
import { Backend, FACTS, FEED_MAX_AGE_MS, MyDay, Person, PersonChanges, relativeTime, ReportInput, SavedChange, WANTS } from './backend/types';
import { isFirebaseMode } from './config';
import { refuseOffense } from './offense';

export * from './backend/types';

/** No máximo tantas novidades, pra não virar lista sem fim. */
const FEED_MAX_ITEMS = 12;

/** Fachada que as telas usam. Escolhe demo (local) ou Firestore pelo config. */
@Injectable({ providedIn: 'root' })
export class DataService {
  private readonly auth = inject(AuthService);
  private readonly backend: Backend = isFirebaseMode ? new FirestoreBackend() : new LocalBackend();

  readonly kind = this.backend.kind;
  readonly me = this.backend.me;
  readonly people = this.backend.people;
  readonly loading = this.backend.loading;
  readonly meReady = this.backend.meReady;
  readonly moodPhotosReady = this.backend.moodPhotosReady;
  readonly requestsReady = this.backend.requestsReady;
  readonly error = this.backend.error;
  readonly connectedPeople = computed(() => this.people().filter((p) => !p.pending));
  readonly canCustomizeMoods = this.backend.canCustomizeMoods;
  readonly murals = this.backend.murals;
  readonly incomingRequests = this.backend.incomingRequests;
  readonly outgoingRequests = this.backend.outgoingRequests;
  readonly blocked = this.backend.blocked;
  /** Os 6 humores padrão (com nome/foto do usuário) e depois os criados por ele. */
  readonly moods = computed<MoodDef[]>(() => {
    const p = this.backend.moodPrefs();
    return [
      ...MOODS.map((m) => ({ ...m, label: p.labels[m.id] || m.label, photo: p.photos[m.id] })),
      ...p.custom.map((c) => ({ ...c, photo: p.photos[c.id], custom: true })),
    ];
  });

  /**
   * Novidades das outras pessoas, da mais nova pra mais antiga: o último humor de cada uma, os
   * recados que deixaram no mural (do casal ou da amizade) e o que mudaram no último "Salvar". Sai do que já está
   * carregado, sem leitura nova no banco.
   */
  readonly feed = computed<FeedItem[]>(() => {
    const since = Date.now() - FEED_MAX_AGE_MS;
    const murals = this.murals();
    return this.connectedPeople()
      .flatMap((p) => [
        ...(p.mood ? [{ at: p.when, item: { id: `humor-${p.id}`, mood: personMood(p)!, text: p.topic ?? undefined }, p }] : []),
        ...(murals[p.id] ?? []).filter((n) => !n.mine)
          .map((n) => ({ at: n.createdAt, item: { id: `recado-${n.id}`, text: n.text, emoji: n.emoji, photo: n.photo, drawing: n.drawing }, p })),
        ...changeCards(p).map((c) => ({ ...c, p })),
      ])
      .filter((e) => e.at !== null && new Date(e.at).getTime() >= since)
      .sort((a, b) => b.at!.localeCompare(a.at!))
      .slice(0, FEED_MAX_ITEMS)
      .map(({ at, item, p }) => ({ ...item, personId: p.id, name: p.name, when: relativeTime(at) }));
  });

  private starting: Promise<void> = Promise.resolve();

  constructor() {
    // Liga/desliga os listeners conforme o login.
    effect(() => {
      const user = this.auth.user();
      untracked(() => {
        if (user) void this.begin(user);
        else this.stop();
      });
    });
  }

  private startedFor: string | null = null;

  /** Liga o banco pra essa conta, uma vez só. Quem precisa dele logo depois do login espera por aqui. */
  private begin(user: AuthUser): Promise<void> {
    if (this.startedFor !== user.uid) {
      this.startedFor = user.uid;
      this.starting = this.backend.start(user);
    }
    return this.starting;
  }

  private stop(): void {
    this.startedFor = null;
    this.backend.stop();
  }

  private async started(): Promise<void> {
    const user = this.auth.user();
    if (user) await this.begin(user);
  }

  person(id: string): Person | undefined {
    return this.people().find((p) => p.id === id);
  }

  updateMe(patch: Partial<Omit<MyDay, 'sharedAt'>>): void {
    this.backend.updateDraft(patch);
  }

  // Todo texto que outra pessoa vai ler passa pelo filtro de ofensas antes de sair daqui.
  shareMood = async () => {
    refuseOffense(this.me().note);
    await this.backend.shareMood();
  };
  saveChanges = async (personId: string, changes: PersonChanges) => {
    refuseOffense(...Object.values(changes.facts));
    return this.backend.saveChanges(personId, changes);
  };
  renameMood = async (id: Mood, label: string) => {
    refuseOffense(label);
    await this.backend.renameMood(id, label);
  };
  readonly myPhoto = this.backend.myPhoto;
  setMyPhoto = (photo: string | null) => this.backend.setMyPhoto(photo);
  setMoodPhoto = (id: Mood, photo: string | null) => this.backend.setMoodPhoto(id, photo);
  addMood = async (label: string, emoji: string) => {
    refuseOffense(label);
    return this.backend.addMood(label, emoji);
  };
  removeMood = (id: Mood) => this.backend.removeMood(id);
  openMural = (personId: string) => this.backend.openMural(personId);
  postToMural = async (personId: string, text: string, photo?: string | null, emoji?: string | null, drawing?: string | null) => {
    refuseOffense(text);
    await this.backend.postToMural(personId, text, photo, emoji, drawing);
  };
  reactToMuralPost = (personId: string, postId: string, emoji: string | null) => this.backend.reactToMuralPost(personId, postId, emoji);
  deleteMuralPost = (personId: string, postId: string) => this.backend.deleteMuralPost(personId, postId);
  createInvite = (label: string, relation: Relation) => this.backend.createInvite(label, relation);
  // O link do convite pode ser a primeira tela, logo depois do cadastro: espera o banco abrir e o meu perfil existir.
  readInvite = async (code: string) => {
    await this.started();
    return this.backend.readInvite(code);
  };
  acceptInvite = async (code: string) => {
    await this.started();
    return this.backend.acceptInvite(code);
  };
  cancelInvite = (code: string) => this.backend.cancelInvite(code);
  sendConnectionRequest = (username: string, relation: Relation) => this.backend.sendConnectionRequest(username, relation);
  acceptConnectionRequest = (requestId: string) => this.backend.acceptConnectionRequest(requestId);
  declineConnectionRequest = (requestId: string) => this.backend.declineConnectionRequest(requestId);
  cancelConnectionRequest = (requestId: string) => this.backend.cancelConnectionRequest(requestId);
  proposeRelation = (personId: string, relation: Relation) => this.backend.proposeRelation(personId, relation);
  setMyConfirmation = (personId: string, confirmed: boolean) => this.backend.setMyConfirmation(personId, confirmed);
  disconnect = (personId: string) => this.backend.disconnect(personId);
  blockPerson = (personId: string, name: string) => this.backend.blockPerson(personId, name);
  unblockPerson = (personId: string) => this.backend.unblockPerson(personId);
  report = (input: ReportInput) => this.backend.report(input);

  /** Confere a senha, apaga os dados e só então o login (sem o login, as regras não deixariam apagar). */
  async deleteAccount(password: string): Promise<void> {
    const user = this.auth.user();
    if (!user) return;
    await this.auth.confirmPassword(password);
    await this.starting.catch(() => {});
    try {
      await this.backend.deleteMyData();
      await this.auth.deleteUser();
    } catch (e) {
      // Parou no meio: religa o app, e dá pra tentar de novo.
      this.startedFor = null;
      void this.begin(user);
      throw e;
    }
    await this.backend.forgetDevice().catch((e) => console.warn('[conta] limpar aparelho', e));
  }

  readonly canReset = typeof this.backend.reset === 'function';
  reset(): void {
    this.backend.reset?.();
  }
}

/**
 * Um card por tipo de mudança. Barrinha comum e íntima salvas juntas viram um card só, e a íntima
 * nunca diz o que mudou: a faixa fica na tela inicial de Pessoas, à vista de quem estiver do lado.
 */
export function changeCards(p: Person): { at: string | null; item: Pick<FeedItem, 'id' | 'kind' | 'text'> }[] {
  const of = (kind: SavedChange['kind']) => p.changes.find((c) => c.kind === kind && c.at);
  const basic = of('quero');
  const secret = of('intimo');
  const facts = of('coisinhas');
  const cards = [];
  if (basic && (!secret || basic.at! >= secret.at!)) {
    const text = WANTS[p.relation].filter((w) => basic.changed.includes(w.id) && p.theirWants[w.id] !== undefined)
      .map((w) => `${w.label} ${wantArrow(p.theirWants[w.id])}`).join(', ');
    if (text) cards.push({ at: basic.at, item: { id: `quero-${p.id}`, kind: 'quero' as const, text } });
  } else if (secret) {
    cards.push({ at: secret.at, item: { id: `quero-${p.id}`, kind: 'quero' as const, text: 'Abre pra ver, é só de vocês dois' } });
  }
  if (facts) {
    const told = FACTS.filter((f) => facts.changed.includes(f.id) && p.theirFacts[f.id]);
    const value = (f: (typeof told)[number]) => (f.spotify && spotifyTrackId(p.theirFacts[f.id]) ? 'uma no Spotify, abre pra ouvir' : p.theirFacts[f.id]);
    const text = told.length === 1 ? `${told[0].label}: ${value(told[0])}` : told.map((f) => f.label).join(', ');
    if (text) cards.push({ at: facts.at, item: { id: `coisinhas-${p.id}`, kind: 'coisinhas' as const, text } });
  }
  return cards;
}

/** O humor que a pessoa compartilhou, já com a foto dela no lugar do emoji. Serve direto no `def` do mm-mood-icon. */
export const personMood = (p: Pick<Person, 'mood' | 'moodPhoto'>): MoodDef | null =>
  p.mood ? { ...moodDef(p.mood), photo: p.moodPhoto ?? undefined } : null;

/** Barrinha em uma setinha: quer mais, quer menos, tanto faz. */
export const wantArrow = (v: number) => (v >= 65 ? '↑' : v <= 35 ? '↓' : '=');
