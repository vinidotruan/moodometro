import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { Router } from '@angular/router';
import { ButtonComponent, DrawingComponent, moodColor, moodDef, MoodIconComponent, pending, SkeletonComponent, SkeletonGroupComponent } from '../../lib/ui';
import { APP_CONFIG } from '../core/config';
import { DataService, intimateOpen, personMood, relativeTime } from '../core/data.service';

/** Quantos recados cabem na janela sem rolar. */
const NOTES = 3;

/**
 * Modo janela: faz o papel de widget. Tela cheia, só leitura, com o humor do par e os últimos recados.
 * É a tela que o ícone da tela inicial abre (start_url do manifest).
 */
@Component({
  selector: 'mm-janela-page',
  imports: [ButtonComponent, DrawingComponent, MoodIconComponent, SkeletonComponent, SkeletonGroupComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '[style.--mood]': 'moodVar()' },
  template: `
    <main class="win">
      @if (partner(); as p) {
        @if (partners().length > 1) {
          <nav class="who" aria-label="Escolher pessoa">
            @for (o of partners(); track o.id) {
              <button type="button" class="chip" [class.on]="o.id === p.id" [attr.aria-pressed]="o.id === p.id" [attr.data-haptic]="o.id === p.id ? null : ''" (click)="show(o.id)">{{ o.name }}</button>
            }
          </nav>
        }

        <section class="hero" aria-live="polite" [class.mm-arrive]="found.late()" [attr.aria-busy]="p.ready.status ? null : true">
          <p class="eyebrow">@if (p.ready.name) { {{ p.name }} hoje } @else { <mm-skeleton width="7em" /> }</p>
          @if (!p.ready.status) {
            <!-- Ainda não sei o humor: nada de "não marcou" antes da hora. -->
            <mm-skeleton-group label="Carregando o humor">
              <mm-skeleton class="bubble-wait" shape="circle" width="168px" height="168px" />
              <div class="mood none"><mm-skeleton width="9em" /></div>
            </mm-skeleton-group>
          } @else {
            <span class="bubble" [class.empty]="!p.mood" [class.mm-arrive]="status.late()">
              @if (p.mood; as m) {
                <mm-mood-icon [mood]="m" [def]="moodLook()" [size]="104" [photoSize]="148" />
              } @else {
                <span class="dots" aria-hidden="true">…</span>
              }
            </span>
            @if (p.mood) {
              <h1 class="mood" [class.mm-arrive]="status.late()">{{ moodLabel() }}</h1>
              @if (p.topic) {
                <p class="topic">Quer falar sobre: {{ p.topic }}</p>
              }
              @if (when()) {
                <p class="when">{{ when() }}</p>
              }
            } @else {
              <h1 class="mood none" [class.mm-arrive]="status.late()">Sem humor marcado hoje</h1>
            }
          }
        </section>

        <section class="notes" aria-labelledby="mm-janela-recados">
          <h2 id="mm-janela-recados" class="label">Últimos recados</h2>
          @if (!p.ready.mural) {
            <mm-skeleton-group label="Carregando recados">
              <div class="list-wait">
                @for (i of [1, 2]; track i) {
                  <div class="note"><span class="body"><span class="text"><mm-skeleton [width]="i === 1 ? '11em' : '8em'" /></span><span class="meta"><mm-skeleton width="5em" /></span></span></div>
                }
              </div>
            </mm-skeleton-group>
          } @else if (notes().length === 0) {
            <p class="none-yet">O mural espera o primeiro recado de vocês.</p>
          } @else {
            <ul>
              @for (n of notes(); track n.id) {
                <li class="note" [class.mine]="n.mine">
                  @if (n.photo; as src) {
                    <img [src]="src" [alt]="'Foto enviada por ' + (n.mine ? 'você' : p.name)" />
                  } @else if (n.photoAway) {
                    <span class="meta">A foto chega quando {{ p.name }} abrir o app.</span>
                  }
                  @if (n.drawing; as d) {
                    <mm-drawing [value]="d" [draw]="!n.mine" [label]="'Desenho de ' + (n.mine ? 'você' : p.name)" />
                  }
                  @if (n.emoji; as e) {
                    <span class="emo" role="img" [attr.aria-label]="'Emoji em destaque: ' + e">{{ e }}</span>
                  }
                  <span class="body">
                    @if (n.text) {
                      <span class="text">{{ n.text }}</span>
                    }
                    <span class="meta">{{ n.mine ? 'Você' : p.name }}@if (n.when) { · {{ n.when }} }</span>
                  </span>
                </li>
              }
            </ul>
          }
        </section>

        <footer class="actions">
          <mm-button size="lg" [block]="true" (click)="router.navigate(['/pessoas', p.id])">Deixar um recado</mm-button>
          @if (canDraw) {
            <mm-button variant="secondary" size="lg" [block]="true" (click)="router.navigate(['/desenho', p.id])">Mandar um desenho</mm-button>
          }
          <mm-button variant="ghost" [block]="true" (click)="router.navigate(['/hoje'])">Abrir o app</mm-button>
        </footer>
      } @else if (data.loading()) {
        <!-- Ainda não sei quem é o par: o desenho da janela em bloco, e o botão do app já funciona. -->
        <mm-skeleton-group label="Carregando">
          <section class="hero">
            <p class="eyebrow"><mm-skeleton width="7em" /></p>
            <mm-skeleton class="bubble-wait" shape="circle" width="168px" height="168px" />
            <div class="mood none"><mm-skeleton width="9em" /></div>
          </section>
          <section class="notes">
            <div class="label"><mm-skeleton width="8em" /></div>
            <div class="list-wait">
              @for (i of [1, 2]; track i) {
                <div class="note"><span class="body"><span class="text"><mm-skeleton [width]="i === 1 ? '11em' : '8em'" /></span><span class="meta"><mm-skeleton width="5em" /></span></span></div>
              }
            </div>
          </section>
        </mm-skeleton-group>
        <footer class="actions">
          <mm-button variant="ghost" [block]="true" (click)="router.navigate(['/hoje'])">Abrir o app</mm-button>
        </footer>
      } @else {
        <section class="hero" [class.mm-arrive]="found.late()">
          <span class="bubble empty"><span class="dots" aria-hidden="true">♡</span></span>
          <h1 class="mood none">A janela abre com um namoro confirmado</h1>
          <p class="topic">Ela mostra o humor do seu par e os últimos recados do mural de vocês.</p>
        </section>
        <footer class="actions">
          <mm-button size="lg" [block]="true" (click)="router.navigate(['/hoje'])">Abrir o app</mm-button>
        </footer>
      }
    </main>
  `,
  styles: `
    :host { display: block; }
    .win {
      max-width: 480px; margin: 0 auto; min-height: var(--mm-screen-h);
      display: flex; flex-direction: column; gap: var(--mm-space-6);
      padding: var(--mm-space-8) var(--mm-page-pad) calc(var(--mm-space-6) + env(safe-area-inset-bottom));
    }
    .bubble-wait { margin-bottom: var(--mm-space-3); }
    .list-wait { display: flex; flex-direction: column; gap: var(--mm-space-2); }
    .list-wait .text { display: block; }

    .who { display: flex; flex-wrap: wrap; justify-content: center; gap: var(--mm-space-2); }
    .chip {
      min-height: var(--mm-touch); padding: 0 var(--mm-space-4); border: 0; border-radius: var(--mm-radius-pill);
      background: var(--mm-surface-raised); color: var(--mm-text);
      font: inherit; font-size: var(--mm-text-sm); font-weight: var(--mm-weight-label); cursor: pointer;
    }
    .chip.on { background: var(--mm-primary); color: var(--mm-on-primary); }

    .hero { display: flex; flex-direction: column; align-items: center; gap: var(--mm-space-2); text-align: center; }
    .eyebrow { margin: 0 0 var(--mm-space-2); font-size: var(--mm-text-sm); color: var(--mm-text-muted); font-weight: var(--mm-weight-label); }
    .bubble {
      width: 168px; height: 168px; border-radius: 50%; display: grid; place-items: center; flex-shrink: 0;
      background: color-mix(in srgb, var(--mood) var(--mm-mood-mix), var(--mm-bg)); color: var(--mm-on-mood);
      box-shadow: var(--mm-shadow-md); margin-bottom: var(--mm-space-3);
    }
    .bubble.empty { background: var(--mm-surface-raised); color: var(--mm-text-muted); box-shadow: none; }
    .dots { font-size: 3rem; line-height: 1; }
    .mood { margin: 0; font-family: var(--mm-font-heading); font-weight: var(--mm-weight-heading); font-size: 2rem; line-height: 1.15; text-wrap: balance; }
    .mood.none { font-size: var(--mm-text-lg); }
    .topic { margin: 0; font-size: var(--mm-text-md); max-width: 30ch; text-wrap: balance; }
    .when { margin: 0; font-size: var(--mm-text-xs); color: var(--mm-text-muted); }

    .notes { display: flex; flex-direction: column; gap: var(--mm-space-3); }
    .label { margin: 0; font-family: var(--mm-font-heading); font-weight: var(--mm-weight-heading); font-size: var(--mm-text-md); }
    .none-yet { margin: 0; font-size: var(--mm-text-sm); color: var(--mm-text-muted); }
    .notes ul { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: var(--mm-space-2); }
    .note {
      display: flex; align-items: center; gap: var(--mm-space-3); min-width: 0;
      padding: var(--mm-space-3) var(--mm-space-4); border-radius: var(--mm-radius-md);
      background: var(--mm-surface); border: var(--mm-border-width) solid var(--mm-card-border); box-shadow: var(--mm-shadow-sm);
    }
    .note img { width: 56px; height: 56px; flex-shrink: 0; border-radius: var(--mm-radius-sm); object-fit: cover; display: block; }
    .note mm-drawing { width: 132px; flex-shrink: 0; }
    .emo {
      flex-shrink: 0; font-size: 2rem; line-height: 1;
      font-family: "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif;
    }
    .body { display: flex; flex-direction: column; gap: 2px; flex: 1; min-width: 0; }
    .text {
      font-size: var(--mm-text-sm); overflow-wrap: anywhere;
      display: -webkit-box; -webkit-line-clamp: 3; line-clamp: 3; -webkit-box-orient: vertical; overflow: hidden;
    }
    .meta { font-size: 0.75rem; color: var(--mm-text-muted); }

    .actions { margin-top: auto; display: flex; flex-direction: column; gap: var(--mm-space-2); }
  `,
})
export class JanelaPage {
  /** `?com=<id>`: qual par mostrar, quando há mais de um namoro confirmado. */
  readonly com = input<string>();
  protected readonly data = inject(DataService);
  protected readonly router = inject(Router);

  protected readonly canDraw = !!APP_CONFIG.drawing;
  protected readonly partners = computed(() => this.data.people().filter((p) => !p.pending && intimateOpen(p)));
  protected readonly partner = computed(() => {
    const all = this.partners();
    return all.find((p) => p.id === this.com()) ?? all[0];
  });
  // O que chega depois de a tela já estar aberta entra suave; o que já estava, entra direto.
  protected readonly found = pending(() => !!this.partner() || !this.data.loading());
  protected readonly status = pending(() => this.partner()?.ready.status ?? true);
  protected readonly moodLabel = computed(() => {
    const m = this.partner()?.mood;
    return m ? moodDef(m).label : '';
  });
  /** O humor do par já com a foto dele, se tiver. */
  protected readonly moodLook = computed(() => {
    const p = this.partner();
    return p ? personMood(p) : null;
  });
  protected readonly moodVar = computed(() => {
    const m = this.partner()?.mood;
    return m ? moodColor(m) : 'transparent';
  });
  protected readonly when = computed(() => relativeTime(this.partner()?.when ?? null));
  protected readonly notes = computed(() => {
    const p = this.partner();
    if (!p) return [];
    return (this.data.murals()[p.id] ?? [])
      .filter((m) => !m.friend)
      .slice(0, NOTES)
      .map((m) => ({ id: m.id, text: m.text, photo: m.photo, photoAway: m.photoAway, drawing: m.drawing, emoji: m.emoji, mine: m.mine, when: relativeTime(m.createdAt) }));
  });

  protected show(id: string): void {
    this.router.navigate(['/janela'], { queryParams: { com: id }, replaceUrl: true });
  }
}
