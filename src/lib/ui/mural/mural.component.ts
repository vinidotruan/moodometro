import { ChangeDetectionStrategy, Component, computed, input, output, signal } from '@angular/core';
import { ButtonComponent } from '../button/button.component';

/** Um recado no mural do casal. */
export interface MuralNote {
  id: string;
  text: string;
  /** Fui eu que escrevi. */
  mine: boolean;
  /** "há 20 min", "ontem"… */
  when: string | null;
}

let nextId = 0;

/**
 * Mural compartilhado entre os dois de um namoro confirmado.
 * Só mostra e emite eventos: quem decide se o mural pode abrir é a tela (e as regras do banco).
 */
@Component({
  selector: 'mm-mural',
  imports: [ButtonComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="box" [attr.aria-labelledby]="id + '-t'">
      <header>
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
          <path d="M12 20s-7-4.4-7-9.5A4 4 0 0 1 12 8a4 4 0 0 1 7 2.5C19 15.6 12 20 12 20z" />
        </svg>
        <h2 class="title" [id]="id + '-t'">{{ title() }}</h2>
        <span class="hint">só vocês dois veem</span>
      </header>

      <form class="composer" (submit)="$event.preventDefault(); send()">
        <label class="sr" [attr.for]="id + '-x'">Recado pro mural</label>
        <textarea
          [id]="id + '-x'"
          class="mm-input"
          rows="2"
          [attr.maxlength]="maxLength()"
          [placeholder]="placeholder()"
          [value]="draft()"
          [disabled]="busy()"
          (input)="draft.set($any($event.target).value)"
        ></textarea>
        <div class="bar">
          <span class="count" [class.near]="left() <= 20" aria-live="polite">{{ left() }}</span>
          <mm-button type="submit" [disabled]="!canSend()" [loading]="busy()">Postar</mm-button>
        </div>
      </form>

      @if (notes().length === 0) {
        <p class="empty">Nada por aqui ainda. Deixa o primeiro recado.</p>
      } @else {
        <ul class="notes">
          @for (n of shown(); track n.id) {
            <li class="note" [class.mine]="n.mine">
              <p class="text">{{ n.text }}</p>
              <p class="meta">
                <span>{{ n.mine ? 'Você' : partnerName() }}@if (n.when) { · {{ n.when }} }</span>
                @if (n.mine) {
                  <button type="button" class="del" (click)="remove.emit(n.id)" [attr.aria-label]="'Apagar recado: ' + n.text">Apagar</button>
                }
              </p>
            </li>
          }
        </ul>
        @if (notes().length > preview()) {
          <button type="button" class="more" [attr.aria-expanded]="all()" (click)="all.set(!all())">
            {{ all() ? 'Mostrar menos' : 'Ver todos (' + notes().length + ')' }}
          </button>
        }
      }
    </section>
  `,
  styles: `
    :host { display: block; }
    .box {
      border: var(--mm-border-width) solid var(--mm-card-border); border-radius: var(--mm-radius-md);
      background: var(--mm-surface); padding: var(--mm-space-5); box-shadow: var(--mm-shadow-md);
      display: flex; flex-direction: column; gap: var(--mm-space-4);
    }
    header { display: flex; align-items: center; gap: var(--mm-space-2); color: var(--mm-text); }
    header svg { color: var(--mm-primary-strong); flex-shrink: 0; }
    .title { margin: 0; font-family: var(--mm-font-heading); font-weight: var(--mm-weight-heading); font-size: var(--mm-text-md); }
    .hint { margin-left: auto; font-size: var(--mm-text-xs); color: var(--mm-text-muted); text-align: right; }
    .composer { display: flex; flex-direction: column; gap: var(--mm-space-2); }
    .composer textarea { resize: none; min-height: 64px; background: var(--mm-bg); box-shadow: none; }
    .bar { display: flex; align-items: center; justify-content: flex-end; gap: var(--mm-space-3); }
    .count { font-size: var(--mm-text-xs); color: var(--mm-text-muted); font-variant-numeric: tabular-nums; }
    .count.near { color: var(--mm-danger); font-weight: 700; }
    .empty { margin: 0; font-size: var(--mm-text-sm); color: var(--mm-text-muted); }
    .notes { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: var(--mm-space-3); }
    .note {
      max-width: 88%; align-self: flex-start; padding: var(--mm-space-3) var(--mm-space-4);
      border-radius: var(--mm-radius-md); border-bottom-left-radius: var(--mm-space-1);
      background: var(--mm-surface-raised); color: var(--mm-text);
      display: flex; flex-direction: column; gap: var(--mm-space-1);
    }
    .note.mine {
      align-self: flex-end; background: var(--mm-primary); color: var(--mm-on-primary);
      border-bottom-left-radius: var(--mm-radius-md); border-bottom-right-radius: var(--mm-space-1);
    }
    .text { margin: 0; font-size: var(--mm-text-sm); white-space: pre-wrap; overflow-wrap: anywhere; }
    .meta { margin: 0; display: flex; align-items: center; justify-content: space-between; gap: var(--mm-space-3); font-size: 0.75rem; color: var(--mm-text-muted); }
    /* Em cima da primária pastel o texto secundário não passa no AA: usa a cor do próprio balão. */
    .note.mine .meta { color: inherit; }
    .del, .more {
      border: 0; background: none; padding: 0; min-height: 24px; cursor: pointer;
      font: inherit; font-weight: 700; color: inherit; text-decoration: underline;
    }
    .more { align-self: center; min-height: var(--mm-touch); font-size: var(--mm-text-sm); color: var(--mm-primary-strong); text-decoration: none; }
    .sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0, 0, 0, 0); white-space: nowrap; }
  `,
})
export class MuralComponent {
  /** Recados, do mais novo pro mais antigo. */
  readonly notes = input<readonly MuralNote[]>([]);
  readonly partnerName = input('');
  readonly title = input('Mural de vocês');
  readonly placeholder = input('Deixa um recado…');
  readonly maxLength = input(280);
  /** Quantos aparecem antes do "Ver todos". */
  readonly preview = input(4);
  readonly busy = input(false);
  readonly post = output<string>();
  readonly remove = output<string>();

  protected readonly id = `mm-mural-${nextId++}`;
  protected readonly draft = signal('');
  protected readonly all = signal(false);
  protected readonly left = computed(() => this.maxLength() - this.draft().length);
  protected readonly canSend = computed(() => this.draft().trim().length > 0 && this.left() >= 0);
  protected readonly shown = computed(() => (this.all() ? this.notes() : this.notes().slice(0, this.preview())));

  protected send(): void {
    if (!this.canSend() || this.busy()) return;
    this.post.emit(this.draft().trim());
    this.draft.set('');
  }
}
