import { ChangeDetectionStrategy, Component, computed, DestroyRef, effect, inject, input, linkedSignal, signal, untracked, viewChild } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import {
  AvatarComponent, ButtonComponent, CoupleFactsComponent, FactChange, HoldButtonComponent, MuralComponent, MuralDraft, MuralNote, MuralReaction, pending, PersonCardComponent, PrivateSectionComponent, Relation, RELATION_LABEL,
  SkeletonComponent, SkeletonGroupComponent, spotifyTrackUrl, together, WantSliderComponent, WantsTodayComponent,
} from '../../lib/ui';
import {
  bothConfirmed, DataService, FACT_MAX, FACTS, intimateOpen, MURAL_PHOTO_MAX_CHARS, MURAL_PHOTO_SIZE, PersonChanges, personMood, relativeTime, WANTS,
} from '../core/data.service';
import { Streak, streak } from '../../lib/ui/foguinho/foguinho';
import { ReportDialogComponent, ReportTarget } from '../components/report-dialog.component';
import { SpotifyPickerComponent } from '../components/spotify-picker.component';
import { AskService } from '../core/ask.service';
import { APP_CONFIG } from '../core/config';
import { FoguinhoService } from '../core/foguinho.service';
import { HapticsService } from '../core/haptics.service';
import { InviteService, inviteUrl } from '../core/invite.service';
import { sendProblem } from '../core/offense';
import { fileToPhoto } from '../core/photo';
import { SpotifyLoginService } from '../core/spotify/spotify-login.service';
import { ToastService } from '../core/toast.service';
import { UpdateService } from '../core/update.service';

@Component({
  selector: 'mm-pessoa-page',
  imports: [AvatarComponent, RouterLink, PersonCardComponent, WantSliderComponent, PrivateSectionComponent, ButtonComponent, MuralComponent, CoupleFactsComponent, ReportDialogComponent, SpotifyPickerComponent, SkeletonComponent, SkeletonGroupComponent, WantsTodayComponent, HoldButtonComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (visible(); as p) {
      <div class="mm-page" [class.mm-arrive]="found.late()" [attr.aria-busy]="partsLoading() ? true : null">
        @if (partsLoading()) {
          <span class="mm-sr-only" role="status">Carregando</span>
        }
        <div style="display:flex;align-items:center;gap:12px">
          <a class="mm-back" routerLink="/pessoas" aria-label="Voltar pra Pessoas">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M15 5l-7 7 7 7" /></svg>
          </a>
          @if (p.ready.name) { <mm-avatar [name]="p.name" [photo]="p.photo" [size]="40" /> }
          <h1 class="mm-h1 title" style="font-size:var(--mm-text-lg)">
            @if (p.ready.name) { {{ p.name }} } @else { <mm-skeleton width="6em" /> }
          </h1>
        </div>

        @if (p.pending) {
          <!-- Convite ainda não aceito -->
          <p class="mm-muted">
            Convite de <strong>{{ relationLabel(p.relation).toLowerCase() }}</strong>. A pessoa abre o link, cria a conta e vocês já ficam
            conectados. O link vale por 7 dias, pra uma pessoa só.
          </p>
          <div class="box invite-card">
            <div class="mm-muted" style="font-size:var(--mm-text-xs)">Link do convite</div>
            <div class="link">{{ link() }}</div>
            <div class="mm-row">
              <mm-button (click)="invites.send(p.inviteCode!, p.relation)">Mandar convite</mm-button>
              <mm-button variant="secondary" (click)="copy()">Copiar link</mm-button>
              <mm-button variant="ghost" (click)="cancel(p.inviteCode!)">Cancelar convite</mm-button>
            </div>
          </div>
        } @else {
          <mm-person-card [name]="p.name" [relation]="p.relation" [mood]="p.mood" [def]="moodLook()" [topic]="p.topic" [when]="when()" [interactive]="false"
            [nameLoading]="!p.ready.name" [statusLoading]="!p.ready.status" [atencao]="!!data.wantsAttention()[p.id]"
            [emptyText]="p.security?.state === 'waiting' ? 'Na versão antiga do app' : 'Sem humor marcado hoje'" />

          <!-- Estado da chave: sem a chave certa, nada meu vai pra essa pessoa. -->
          @if (p.security?.state === 'changed') {
            <div class="box notice" role="alert">
              <strong><span aria-hidden="true">🔑 </span>{{ p.name }} está com uma chavinha nova</strong>
              <span class="mm-muted">Quase sempre é porque {{ p.name }} entrou num celular novo sem o código e começou do zero.</span>
              <span class="mm-muted">Confirma com {{ p.name }} numa ligação ou ao vivo antes de tocar no botão.</span>
              @if (p.security?.safetyNumber; as n) {
                <span class="mm-muted">Na ligação, pede pra {{ p.name }} abrir a sua página e tocar em "Conferir a segurança". O número tem que ser este:</span>
                <p class="number">{{ n }}</p>
              }
              <div class="mm-row">
                <mm-button [loading]="busy()" (click)="trust(p.name, p.security!.newKey!)">É {{ p.name }} mesmo</mm-button>
              </div>
            </div>
          } @else if (p.security?.state === 'waiting') {
            <div class="box notice" role="status">
              <strong><span aria-hidden="true">⏳ </span>Essa pessoa ainda está na versão antiga do app</strong>
              <span class="mm-muted">Pede pra ela fechar e abrir o Moodômetro de novo.</span>
            </div>
          }

          <!-- Estado da relação -->
          @if (!both()) {
            <div class="box" role="status">
              @if (p.confirmedByMe) {
                <strong>Esperando {{ p.name }} confirmar</strong>
                <span class="mm-muted">Você propôs {{ relationLabel(p.relation) }}. Até a outra pessoa confirmar, o mural de vocês fica fechado.</span>
              } @else {
                <strong>{{ p.name }} propôs {{ relationLabel(p.relation) }}</strong>
                <span class="mm-muted">Confirmando, vocês dois veem as categorias de {{ relationLabel(p.relation).toLowerCase() }}.</span>
                <div class="mm-row">
                  <mm-button (click)="confirm(true)" [loading]="busy()">Confirmar</mm-button>
                  <mm-button variant="secondary" (click)="propose(other(p.relation))" [disabled]="busy()">Prefiro {{ relationLabel(other(p.relation)).toLowerCase() }}</mm-button>
                </div>
              }
            </div>
          }

          <!-- Na versão antiga nada dela abre aqui: o cartão só diria "ainda não marcou", com o nome provisório no meio. -->
          @if (p.security?.state !== 'waiting') {
            <mm-wants-today [name]="p.name" [wants]="wantList()" [values]="p.theirWants" [personId]="p.id" [intimateOpen]="open()"
              [changes]="p.changes" [loading]="!p.ready.wants" />
          }

          @if (both()) {
            <mm-mural [notes]="mural()" [partnerName]="p.name" [busy]="posting()" [photo]="notePhoto()" [loading]="!p.ready.mural" [canDraw]="canDraw" (draw)="router.navigate(['/desenho', p.id])"
              (post)="postNote($event)" (react)="reactNote($event)" (remove)="removeNote($event)" (report)="reporting.set({ personId: p.id, personName: p.name, postId: $event })" (pickPhoto)="pickNotePhoto($event)" (clearPhoto)="notePhoto.set(null)"
              [streak]="streak()" (pauseStreak)="pauseStreak($event)" />
          }
          @if (p.relation === 'namoro') {
            @if (open()) {
              <a class="janela-link" routerLink="/janela" [queryParams]="{ com: p.id }">Abrir o modo janela</a>
              <mm-couple-facts [facts]="facts" [maxLength]="factMax" [partnerName]="p.name" [theirs]="p.theirFacts" [mine]="myFacts()"
                [(editing)]="editingFacts" [disabled]="saving()" [loading]="!p.ready.facts" (edit)="editFact($event)" (save)="save()"
                [spotifyPick]="spotify.available" (pickSpotify)="openSpotify()" />
            } @else {
              <p class="mural-locked" role="note">O mural e as coisinhas de vocês abrem quando os dois confirmarem o namoro.</p>
            }
          } @else if (!both()) {
            <p class="mural-locked" role="note">O mural de vocês abre quando os dois confirmarem a amizade.</p>
          }

          <h2 class="mm-h2">O que eu quero hoje</h2>
          @for (w of basic(); track w.id) {
            <mm-want-slider [label]="w.label" [low]="w.low" [high]="w.high" [loading]="!p.ready.wants"
              [value]="want(w.id)" [disabled]="saving()" (valueChange)="editWant(w.id, $event)" />
          }

          @if (p.relation === 'namoro') {
            <mm-private-section [unlocked]="open()" lockedText="A parte íntima abre quando os dois confirmarem o namoro">
              @for (w of intimate(); track w.id) {
                <mm-want-slider [label]="w.label" [low]="w.low" [high]="w.high" [loading]="!p.ready.wants"
                  [value]="want(w.id)" [disabled]="saving()" (valueChange)="editWant(w.id, $event)" />
              }
            </mm-private-section>
          } @else {
            <mm-private-section [unlocked]="false" lockedText="Seção íntima oculta em amizades" />
          }
          <p class="mm-muted" style="font-size:var(--mm-text-xs)">{{ p.name }} só vê o que você mudou depois que você salvar.</p>

          <details class="more">
            <summary>Relação com {{ p.name }}</summary>
            <div class="more-body">
              @if (both()) {
                <mm-button variant="secondary" [block]="true" [disabled]="busy()" (click)="propose(other(p.relation))">
                  Propor mudar pra {{ relationLabel(other(p.relation)).toLowerCase() }}
                </mm-button>
                <span class="mm-muted" style="font-size:var(--mm-text-xs)">
                  @if (p.relation === 'namoro') {
                    Virar amizade apaga o mural do namoro, as coisinhas e a parte íntima de vocês. Na amizade, o mural começa vazio.
                  } @else {
                    Mudar a relação fecha o mural de vocês até {{ p.name }} confirmar.
                  }
                </span>
              }
              @if (p.confirmedByMe && p.relation === 'namoro') {
                <mm-button variant="ghost" [block]="true" [disabled]="busy()" (click)="confirm(false)">Retirar minha confirmação</mm-button>
              }
              @if (p.security?.state !== 'changed' && p.security?.safetyNumber; as n) {
                <details class="safety">
                  <summary>Conferir a segurança</summary>
                  <p class="mm-muted">Abre esta parte no celular de {{ p.name }} também. Se os números forem iguais, só vocês dois leem o que trocam. Se forem diferentes, não manda nada e fala com a gente.</p>
                  <p class="number">{{ n }}</p>
                </details>
              }
              <!-- Sem volta e sem outra pergunta: segura até encher. Teclado e leitor de tela confirmam pela janela de sempre. -->
              <mm-hold-button label="Segure para desfazer a conexão" [block]="true" [disabled]="busy()" (confirmed)="disconnect()" (fallback)="askDisconnect(p.name)" />
              <mm-button variant="ghost" [block]="true" [disabled]="busy()" (click)="block(p.name)">Bloquear {{ p.name }}</mm-button>
              <mm-button variant="ghost" [block]="true" [disabled]="busy()" (click)="reporting.set({ personId: p.id, personName: p.name })">Denunciar {{ p.name }}</mm-button>
            </div>
          </details>

          @if (dirty() || saving()) {
            <div class="save mm-action-bar" animate.leave="mm-leaving" role="region" aria-label="Mudanças não salvas">
              <mm-button variant="ghost" [disabled]="saving()" (click)="discard()">Descartar</mm-button>
              <mm-button class="save-main" [block]="true" [loading]="saving()" (click)="save()">Salvar</mm-button>
            </div>
          }
        }
      </div>
    } @else if (person() || data.loading()) {
      <!-- Ainda não sei quem é (ou o resto vem logo atrás): o voltar já funciona, o resto é bloco do tamanho do que vem. -->
      <div class="mm-page" aria-busy="true">
        <div style="display:flex;align-items:center;gap:12px">
          <a class="mm-back" routerLink="/pessoas" aria-label="Voltar pra Pessoas">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M15 5l-7 7 7 7" /></svg>
          </a>
          <div class="mm-h1 title" style="font-size:var(--mm-text-lg)"><mm-skeleton width="6em" /></div>
        </div>
        <mm-skeleton-group label="Carregando">
          <mm-person-card name="" [interactive]="false" [nameLoading]="true" [relationLoading]="true" [statusLoading]="true" />
          <h2 class="mm-h2">O que eu quero hoje</h2>
          @for (i of [1, 2, 3, 4]; track i) {
            <div class="slider-wait">
              <span class="lbl"><mm-skeleton width="7em" /></span>
              <span class="trk"><mm-skeleton shape="pill" height="8px" /></span>
              <span class="ends"><mm-skeleton width="3em" /><mm-skeleton width="3em" /></span>
            </div>
          }
        </mm-skeleton-group>
      </div>
    } @else {
      <div class="mm-page">
        <h1 class="mm-h1">Pessoa não encontrada</h1>
        <a routerLink="/pessoas">Voltar</a>
      </div>
    }
    <!-- Fora do @if: ao bloquear, a pessoa some da lista e a janela precisa terminar de fechar. -->
    <mm-report-dialog [target]="reporting()" (closed)="reporting.set(null)" (sent)="reported($event.blocked)" />
    @if (spotify.available) {
      <mm-spotify-picker (picked)="pickSong($event)" (retry)="openSpotify()" (write)="writeSong()" />
    }
  `,
  styles: `
    .title { flex: 1; min-width: 0; }
    /* O mesmo desenho do mm-want-slider, pra quando ainda não sei nem quais são as barrinhas. */
    .slider-wait { display: flex; flex-direction: column; gap: var(--mm-space-1); }
    .slider-wait .lbl { font-size: var(--mm-text-md); }
    .slider-wait .trk { height: var(--mm-touch); display: flex; align-items: center; }
    .slider-wait .trk mm-skeleton { width: 100%; }
    .slider-wait .ends { display: flex; justify-content: space-between; font-size: var(--mm-text-xs); }
    .box {
      display: flex; flex-direction: column; gap: var(--mm-space-2); padding: var(--mm-space-4);
      border-radius: var(--mm-radius-md); background: var(--mm-surface); border: var(--mm-border-width) solid var(--mm-card-border);
      box-shadow: var(--mm-shadow-sm);
    }
    /* Aviso calmo: borda da cor do tema, sem vermelho. */
    .notice { border-color: var(--mm-primary-strong); }
    .safety summary { min-height: var(--mm-touch); display: flex; align-items: center; justify-content: center; cursor: pointer; font-size: var(--mm-text-sm); font-weight: 700; color: var(--mm-text-muted); }
    .number { margin: var(--mm-space-2) 0; text-align: center; font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 1.125rem; font-weight: 700; word-spacing: 0.4em; }
    .link { font-weight: 700; word-break: break-all; font-size: var(--mm-text-sm); }
    /* O cartão do convite vira e mostra o link, com uma molinha no fim. Movimento reduzido: aparece parado. */
    .invite-card { animation: mm-card-flip 560ms var(--mm-spring) both; }
    @keyframes mm-card-flip { from { transform: perspective(900px) rotateY(-100deg); opacity: 0; } 30% { opacity: 1; } }
    .mural-locked {
      margin: 0; padding: var(--mm-space-3) var(--mm-space-4); border-radius: var(--mm-radius-md);
      border: var(--mm-border-width) dashed var(--mm-border-strong); font-size: var(--mm-text-xs); color: var(--mm-text-muted);
    }
    .janela-link {
      align-self: center; min-height: var(--mm-touch); display: inline-flex; align-items: center;
      font-size: var(--mm-text-sm); font-weight: 700; color: var(--mm-primary-strong); text-decoration: none;
    }
    /* Fica logo acima da barra de abas enquanto tiver algo pra salvar (.mm-action-bar, em styles.scss). */
    .save {
      display: flex; align-items: center; gap: var(--mm-space-2);
      padding: var(--mm-space-2); border-radius: var(--mm-radius-pill); background: var(--mm-surface);
      border: var(--mm-border-width) solid var(--mm-card-border); box-shadow: 0 8px 24px color-mix(in srgb, var(--mm-text) 18%, transparent);
      animation: save-in 220ms var(--mm-ease);
    }
    /* Salvou ou descartou: a barra desce e some, mais rápido do que entrou. */
    .save.mm-leaving { animation: save-out var(--mm-duration) var(--mm-ease) forwards; pointer-events: none; }
    .save-main { flex: 1; }
    @keyframes save-in { from { opacity: 0; transform: translateY(16px); } }
    @keyframes save-out { to { opacity: 0; transform: translateY(12px); } }
    .more { border-top: var(--mm-border-width) solid var(--mm-border); padding-top: var(--mm-space-3); }
    .more summary { min-height: var(--mm-touch); display: flex; align-items: center; cursor: pointer; font-weight: 700; color: var(--mm-text-muted); }
    .more-body { display: flex; flex-direction: column; gap: var(--mm-space-2); padding-top: var(--mm-space-2); }
  `,
})
export class PessoaPage {
  protected readonly invites = inject(InviteService);
  readonly id = input.required<string>();
  protected readonly data = inject(DataService);
  private readonly toast = inject(ToastService);
  private readonly ask = inject(AskService);
  protected readonly router = inject(Router);
  private readonly haptics = inject(HapticsService);
  private readonly foguinho = inject(FoguinhoService);
  protected readonly busy = signal(false);

  protected readonly person = computed(() => this.data.people().find((p) => p.id === this.id()));
  // O que chega depois de a tela já estar aberta entra suave; o que já estava, entra direto.
  /** A pessoa só entra quando nome, humor e o resto também chegaram, ou depois de um instante: entra tudo junto. */
  private readonly shown = together(
    () => !!this.person(),
    () => {
      const r = this.person()?.ready;
      return !!r && r.name && r.status && r.wants && r.facts && r.mural;
    },
  );
  protected readonly visible = computed(() => (this.shown() ? this.person() : undefined));
  protected readonly found = pending(() => !!this.visible() || !(this.person() || this.data.loading()));
  /** Nome, humor ou barrinhas ainda chegando (mural e coisinhas avisam por conta própria). */
  protected readonly partsLoading = computed(() => {
    const r = this.person()?.ready;
    return !!r && !(r.name && r.status && r.wants);
  });
  protected readonly both = computed(() => {
    const p = this.person();
    return !!p && bothConfirmed(p);
  });
  protected readonly open = computed(() => {
    const p = this.person();
    return !!p && intimateOpen(p);
  });
  protected readonly when = computed(() => relativeTime(this.person()?.when ?? null));
  /** O humor da pessoa já com a foto dela, se tiver. */
  protected readonly moodLook = computed(() => {
    const p = this.person();
    return p ? personMood(p) : null;
  });
  protected readonly canDraw = !!APP_CONFIG.drawing;
  protected readonly posting = signal(false);
  protected readonly notePhoto = signal<string | null>(null);
  protected readonly mural = computed<MuralNote[]>(() =>
    (this.data.murals()[this.id()] ?? []).map((m) => ({
      id: m.id, text: m.text, photo: m.photo, photoAway: m.photoAway, drawing: m.drawing, emoji: m.emoji, reaction: m.reaction, mine: m.mine, when: relativeTime(m.createdAt),
    })),
  );
  protected readonly link = computed(() => inviteUrl(this.person()?.inviteCode ?? '', this.person()?.relation ?? 'amizade'));
  protected readonly wantList = computed(() => WANTS[this.person()?.relation ?? 'amizade']);
  protected readonly basic = computed(() => WANTS[this.person()?.relation ?? 'amizade'].filter((w) => !w.intimate));
  protected readonly intimate = computed(() => WANTS[this.person()?.relation ?? 'amizade'].filter((w) => w.intimate));

  // ---------- o que eu mudei e ainda não salvei (zera ao trocar de pessoa) ----------
  protected readonly facts = FACTS;
  protected readonly factMax = FACT_MAX;
  protected readonly saving = signal(false);
  protected readonly editingFacts = linkedSignal({ source: this.id, computation: () => false });
  private readonly wantDraft = linkedSignal({ source: this.id, computation: (): Record<string, number> => ({}) });
  private readonly factDraft = linkedSignal({ source: this.id, computation: (): Record<string, string> => ({}) });
  protected readonly myFacts = computed(() => ({ ...this.person()?.myFacts, ...this.factDraft() }));

  /** Só o que está diferente do que já foi salvo: voltar a barrinha pro lugar tira da lista. */
  private readonly changes = computed<PersonChanges>(() => {
    const p = this.person();
    if (!p || p.pending) return { wants: {}, facts: {} };
    const open = this.open();
    const usable = new Set(WANTS[p.relation].filter((w) => !w.intimate || open).map((w) => w.id));
    return {
      wants: Object.fromEntries(Object.entries(this.wantDraft()).filter(([k, v]) => usable.has(k) && v !== (p.myWants[k] ?? 50))),
      facts: open ? Object.fromEntries(Object.entries(this.factDraft()).filter(([k, v]) => v.trim() !== (p.myFacts[k] ?? ''))) : {},
    };
  });
  protected readonly dirty = computed(() => {
    const c = this.changes();
    return Object.keys(c.wants).length + Object.keys(c.facts).length > 0;
  });

  protected want(id: string): number {
    return this.wantDraft()[id] ?? this.person()?.myWants[id] ?? 50;
  }

  protected editWant(id: string, value: number): void {
    this.wantDraft.update((d) => ({ ...d, [id]: value }));
  }

  protected editFact({ id, value }: FactChange): void {
    this.factDraft.update((d) => ({ ...d, [id]: value }));
  }

  // ---------- música escolhida no Spotify ----------
  protected readonly spotify = inject(SpotifyLoginService);
  private readonly coupleFacts = viewChild(CoupleFactsComponent);

  constructor() {
    // Mudança sem salvar ou foto escolhida pro mural: a versão nova do site espera.
    inject(UpdateService).hold(() => this.dirty() || this.saving() || this.notePhoto() !== null);
    effect(() => {
      const id = this.id();
      untracked(() => {
        this.data.openMural(id);
        // Olhinhos: cada vez que a tela abre conta uma abertura do mural (só no namoro; quem decide é o DataService).
        this.data.visitMural(id);
      });
    });
    effect(() => {
      const id = this.id();
      // Desligado: nem lê as datas.
      if (!this.both() || !this.foguinho.on()) return;
      untracked(() => {
        if (this.muralDays()?.id === id) return;
        // O que já está no mural carregado entra pelo computed; aqui só os dias mais antigos.
        void this.data.muralDates(id).then((d) => {
          if (this.id() === id) this.muralDays.set({ id, ...d });
        });
      });
    });
    // Virou o dia com a página aberta: o foguinho recalcula.
    const tick = setInterval(() => this.now.set(Date.now()), 60_000);
    inject(DestroyRef).onDestroy(() => clearInterval(tick));
    effect(() => {
      const id = this.id();
      untracked(() => {
        const draft = this.spotify.resume(id);
        if (!draft) return;
        this.wantDraft.set(draft.wants);
        this.factDraft.set(draft.facts);
        this.editingFacts.set(true);
      });
    });
    inject(DestroyRef).onDestroy(() => this.spotify.close());
  }

  protected openSpotify(): void {
    void this.spotify.start({ personId: this.id(), wants: this.wantDraft(), facts: this.factDraft() });
  }

  /** Entra no rascunho como se a pessoa tivesse colado o link: quem guarda é o Salvar. */
  protected pickSong(trackId: string): void {
    this.editFact({ id: 'musica', value: spotifyTrackUrl(trackId) });
    this.coupleFacts()?.focusSpotify();
  }

  protected writeSong(): void {
    this.editingFacts.set(true);
    this.coupleFacts()?.focusSpotify();
  }

  protected discard(): void {
    this.wantDraft.set({});
    this.factDraft.set({});
    this.editingFacts.set(false);
  }

  protected async save(): Promise<void> {
    if (this.saving()) return;
    if (!this.dirty()) {
      this.editingFacts.set(false);
      return;
    }
    const name = this.person()!.name;
    this.saving.set(true);
    try {
      const result = await this.data.saveChanges(this.id(), this.changes());
      this.discard();
      this.haptics.success();
      this.toast.show(result === 'queued' ? 'Salvo. Envio quando a internet voltar' : `Salvo! ${name} já consegue ver`);
    } catch (e) {
      // O rascunho continua aqui: dá pra tocar em Salvar de novo.
      this.toast.show(sendProblem(e, 'Não deu pra salvar agora. Tenta de novo?'));
    } finally {
      this.saving.set(false);
    }
  }

  /** Antes salvava sozinho: avisa pra ninguém sair achando que já foi. */
  canLeave(): boolean | Promise<boolean> {
    return !this.dirty() || this.saving() || this.ask.confirm('Você mudou coisas e não salvou. Sair mesmo assim?', 'Sair');
  }

  protected relationLabel = (r: Relation) => RELATION_LABEL[r];
  protected other = (r: Relation): Relation => (r === 'namoro' ? 'amizade' : 'namoro');

  private async run(fn: () => Promise<unknown>, ok: string): Promise<void> {
    this.busy.set(true);
    try {
      await fn();
      this.toast.show(ok);
    } catch (e) {
      this.toast.show(sendProblem(e, 'Não deu certo agora. Tenta de novo?'));
    } finally {
      this.busy.set(false);
    }
  }

  protected confirm(on: boolean) {
    return this.run(() => this.data.setMyConfirmation(this.id(), on), on ? 'Relação confirmada' : 'Confirmação retirada');
  }

  /** Só depois de perguntar pra pessoa por fora: é isso que separa aparelho novo de impostor. */
  protected trust(name: string, key: string) {
    if (!confirm(`Você conferiu com ${name}, numa ligação ou ao vivo, que a chavinha nova é de ${name} mesmo?`)) return;
    return this.run(() => this.data.trustNewKey(this.id(), key), `Pronto. ${name} já pode receber de novo`);
  }

  protected propose(r: Relation) {
    if (this.person()?.relation === 'namoro' && r !== 'namoro' && !confirm('Virar amizade apaga na hora o mural, as coisinhas e a parte íntima. Não tem como desfazer. Continuar?')) return;
    return this.run(() => this.data.proposeRelation(this.id(), r), `Proposta de ${RELATION_LABEL[r].toLowerCase()} enviada`);
  }

  protected async reactNote(r: MuralReaction): Promise<void> {
    try {
      await this.data.reactToMuralPost(this.id(), r.id, r.emoji);
    } catch (e) {
      this.toast.show(sendProblem(e, 'Não deu pra reagir agora. Tenta de novo?'));
    }
  }

  private readonly muralBox = viewChild(MuralComponent);
  /** Datas (só datas) dos recados dos últimos 120 dias, pra contar o foguinho. Vem uma vez ao abrir; o que chega depois entra pelo mural carregado. */
  private readonly muralDays = signal<{ id: string; mine: number[]; theirs: number[] } | null>(null);
  private readonly now = signal(Date.now());
  protected readonly streak = computed<Streak | null>(() => {
    if (!this.foguinho.on()) return null;
    const p = this.person();
    if (!p || !bothConfirmed(p)) return null;
    const base = this.muralDays();
    if (!base || base.id !== p.id) return null;
    const mine = [...base.mine];
    const theirs = [...base.theirs];
    for (const n of this.data.murals()[p.id] ?? []) (n.mine ? mine : theirs).push(n.createdAt ? Date.parse(n.createdAt) : this.now());
    return streak({ mine, theirs, now: this.now(), pause: p.streakPause ?? null });
  });

  protected async pauseStreak(days: number): Promise<void> {
    try {
      await this.data.pauseStreak(this.id(), days);
      this.now.set(Date.now());
      this.haptics.success();
      this.toast.show(days > 0 ? `Foguinho pausado por ${days === 1 ? '1 dia' : `${days} dias`}. Ele espera vocês 💜` : 'Foguinho de volta 💜');
    } catch (e) {
      console.warn('[foguinho] pausar falhou', e);
      this.toast.show(sendProblem(e, 'Não deu pra pausar agora. Tenta de novo?'));
    }
  }

  protected async postNote(draft: MuralDraft): Promise<void> {
    this.posting.set(true);
    try {
      await this.data.postToMural(this.id(), draft.text, this.notePhoto(), draft.emoji);
      this.notePhoto.set(null);
      this.now.set(Date.now());
      this.haptics.success();
      this.muralBox()?.celebrate();
    } catch (e) {
      this.muralBox()?.restore(draft);
      this.toast.show(sendProblem(e, 'Não deu pra postar agora. Tenta de novo?'));
    } finally {
      this.posting.set(false);
    }
  }

  protected async pickNotePhoto(file: File): Promise<void> {
    try {
      this.notePhoto.set(await fileToPhoto(file, MURAL_PHOTO_SIZE, MURAL_PHOTO_MAX_CHARS));
    } catch (e) {
      this.toast.show(e instanceof Error ? e.message : 'Não deu pra usar essa foto');
    }
  }

  protected async removeNote(postId: string): Promise<void> {
    try {
      await this.data.deleteMuralPost(this.id(), postId);
      this.toast.show('Recado apagado');
    } catch {
      this.toast.show('Não deu pra apagar agora.');
    }
  }

  protected readonly reporting = signal<ReportTarget | null>(null);

  protected reported(blocked: boolean): void {
    this.toast.show(blocked ? 'Denúncia enviada e pessoa bloqueada' : 'Denúncia enviada');
    if (blocked) this.router.navigate(['/pessoas']);
  }

  protected async block(name: string): Promise<void> {
    if (!(await this.ask.confirm(`Bloquear ${name}? A conexão acaba, seus recados no mural${this.person()?.relation === 'namoro' ? ' e suas coisinhas' : ''} são apagados e ninguém dos dois consegue adicionar o outro. ${name} não recebe aviso.`, 'Bloquear'))) return;
    this.busy.set(true);
    try {
      await this.data.blockPerson(this.id(), name);
      this.toast.show('Pessoa bloqueada');
      await this.router.navigate(['/pessoas']);
    } catch {
      this.toast.show('Não deu pra bloquear agora. Tenta de novo?');
    } finally {
      this.busy.set(false);
    }
  }

  protected async askDisconnect(name: string): Promise<void> {
    if (await this.ask.confirm(`Desfazer a conexão com ${name}?`, 'Desfazer')) await this.disconnect();
  }

  protected async disconnect(): Promise<void> {
    await this.run(() => this.data.disconnect(this.id()), 'Conexão desfeita');
    this.router.navigate(['/pessoas']);
  }

  protected async cancel(code: string): Promise<void> {
    await this.run(() => this.data.cancelInvite(code), 'Convite cancelado');
    this.router.navigate(['/pessoas']);
  }

  protected async copy(): Promise<void> {
    try {
      await navigator.clipboard.writeText(this.link());
      this.toast.show('Link copiado');
    } catch {
      this.toast.show('Não deu pra copiar aqui. Seleciona o link e copia.');
    }
  }
}
