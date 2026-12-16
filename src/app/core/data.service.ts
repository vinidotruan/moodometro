import { computed, effect, inject, Injectable, untracked } from '@angular/core';
import { FeedItem, Mood, MOODS, MoodDef, moodDef, Relation } from '../../lib/ui';
import { AuthService } from './auth/auth.service';
import { FirestoreBackend } from './backend/firestore-backend';
import { LocalBackend } from './backend/local-backend';
import { Backend, MyDay, Person, relativeTime, ReportInput } from './backend/types';
import { isFirebaseMode } from './config';

export * from './backend/types';

/** Novidade mais velha que isso sai da faixa; e no máximo tantas, pra não virar lista sem fim. */
const FEED_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;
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
   * Novidades das outras pessoas, da mais nova pra mais antiga: o último humor de cada uma e os
   * recados que deixaram no mural. Sai do que já está carregado, sem leitura nova no banco.
   */
  readonly feed = computed<FeedItem[]>(() => {
    const since = Date.now() - FEED_MAX_AGE_MS;
    const murals = this.murals();
    return this.connectedPeople()
      .flatMap((p) => [
        ...(p.mood ? [{ at: p.when, item: { id: `humor-${p.id}`, mood: moodDef(p.mood), text: p.topic ?? undefined }, p }] : []),
        ...(murals[p.id] ?? []).filter((n) => !n.mine)
          .map((n) => ({ at: n.createdAt, item: { id: `recado-${n.id}`, text: n.text, emoji: n.emoji, photo: n.photo }, p })),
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
        if (user) this.starting = this.backend.start(user);
        else this.backend.stop();
      });
    });
  }

  person(id: string): Person | undefined {
    return this.people().find((p) => p.id === id);
  }

  updateMe(patch: Partial<Omit<MyDay, 'sharedAt'>>): void {
    this.backend.updateDraft(patch);
  }

  shareMood = () => this.backend.shareMood();
  setMyWant = (personId: string, wantId: string, value: number) => this.backend.setMyWant(personId, wantId, value);
  renameMood = (id: Mood, label: string) => this.backend.renameMood(id, label);
  setMoodPhoto = (id: Mood, photo: string | null) => this.backend.setMoodPhoto(id, photo);
  addMood = (label: string, emoji: string) => this.backend.addMood(label, emoji);
  removeMood = (id: Mood) => this.backend.removeMood(id);
  postToMural = (personId: string, text: string, photo?: string | null, emoji?: string | null) =>
    this.backend.postToMural(personId, text, photo, emoji);
  reactToMuralPost = (personId: string, postId: string, emoji: string | null) => this.backend.reactToMuralPost(personId, postId, emoji);
  deleteMuralPost = (personId: string, postId: string) => this.backend.deleteMuralPost(personId, postId);
  createInvite = (label: string, relation: Relation) => this.backend.createInvite(label, relation);
  readInvite = (code: string) => this.backend.readInvite(code);
  acceptInvite = (code: string) => this.backend.acceptInvite(code);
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
      this.starting = this.backend.start(user);
      throw e;
    }
    await this.backend.forgetDevice().catch((e) => console.warn('[conta] limpar aparelho', e));
  }

  readonly canReset = typeof this.backend.reset === 'function';
  reset(): void {
    this.backend.reset?.();
  }
}

/** Link público de um convite (hash routing). */
export function inviteUrl(code: string): string {
  const base = location.href.split('#')[0];
  return `${base}#/convite/${code}`;
}
