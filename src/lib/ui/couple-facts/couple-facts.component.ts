import { ChangeDetectionStrategy, Component, computed, input, model, output } from '@angular/core';
import { ButtonComponent } from '../button/button.component';
import { pending, SkeletonComponent, SkeletonGroupComponent } from '../skeleton/skeleton.component';

/** Um item das coisinhas do casal (cor favorita, série…). */
export interface CoupleFact {
  id: string;
  label: string;
  emoji: string;
  /** Exemplo mostrado no campo vazio. */
  example: string;
}

export interface FactChange {
  id: string;
  value: string;
}

let nextId = 0;

/**
 * Coisinhas do casal: cada um conta as suas e as duas respostas ficam lado a lado.
 * Só mostra e edita; quem guarda o rascunho e salva é a página.
 */
@Component({
  selector: 'mm-couple-facts',
  imports: [ButtonComponent, SkeletonComponent, SkeletonGroupComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="box" [attr.aria-labelledby]="id">
      <header>
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
          <path d="M12 20s-8-4.6-8-10.3A4.5 4.5 0 0 1 12 7a4.5 4.5 0 0 1 8 2.7C20 15.4 12 20 12 20z" />
        </svg>
        <h2 class="title" [id]="id">Coisinhas de vocês</h2>
        <span class="hint">só vocês dois veem</span>
      </header>

      @if (loading()) {
        <!-- Sem editar antes de chegar: o que já foi contado ainda não está na tela. -->
        <div class="list" aria-busy="true">
          <mm-skeleton-group label="Carregando as coisinhas">
            @for (r of [1, 2]; track r) {
              <div class="row">
                <span class="dt"><mm-skeleton width="7em" /></span>
                <span class="dd"><span class="who"><mm-skeleton width="3em" /></span><mm-skeleton width="6em" /></span>
                <span class="dd"><span class="who"><mm-skeleton width="3em" /></span><mm-skeleton width="5em" /></span>
              </div>
            }
          </mm-skeleton-group>
        </div>
        <mm-button variant="secondary" [block]="true" [disabled]="true">Contar as minhas</mm-button>
      } @else if (editing()) {
        <form class="form" (submit)="$event.preventDefault(); save.emit()">
          @for (f of facts(); track f.id) {
            <label class="field">
              <span><span aria-hidden="true">{{ f.emoji }}</span> {{ f.label }}</span>
              <input class="mm-input" autocomplete="off" enterkeyhint="done" [attr.maxlength]="maxLength()" [placeholder]="f.example"
                [value]="mine()[f.id] ?? ''" [disabled]="disabled()" (input)="edit.emit({ id: f.id, value: $any($event.target).value })" />
            </label>
          }
          <!-- Enter no teclado envia o formulário. -->
          <button type="submit" class="mm-sr-only" tabindex="-1" aria-hidden="true"></button>
        </form>
      } @else {
        @if (shown().length) {
          <dl class="list" [class.arrive]="state.late()">
            @for (f of shown(); track f.id) {
              <div class="row">
                <dt><span aria-hidden="true">{{ f.emoji }}</span> {{ f.label }}</dt>
                <dd><span class="who">{{ partnerName() }}</span> <span [class.none]="!theirs()[f.id]">{{ theirs()[f.id] || 'Ainda não contou' }}</span></dd>
                <dd><span class="who">Você</span> <span [class.none]="!mine()[f.id]">{{ mine()[f.id] || 'Ainda não contou' }}</span></dd>
              </div>
            }
          </dl>
        } @else {
          <p class="empty" [class.arrive]="state.late()">Cor favorita, série, o doce que salva o dia… Conta as suas e {{ partnerName() }} vê aqui.</p>
        }
        <mm-button variant="secondary" [block]="true" (click)="editing.set(true)">{{ hasMine() ? 'Editar as minhas' : 'Contar as minhas' }}</mm-button>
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
    header { display: flex; align-items: center; gap: var(--mm-space-2); }
    header svg { color: var(--mm-primary-strong); flex-shrink: 0; }
    .title { margin: 0; font-family: var(--mm-font-heading); font-weight: var(--mm-weight-heading); font-size: var(--mm-text-md); }
    .hint { margin-left: auto; font-size: var(--mm-text-xs); color: var(--mm-text-muted); text-align: right; }
    .list { margin: 0; display: flex; flex-direction: column; gap: var(--mm-space-3); }
    .row { display: grid; grid-template-columns: 1fr 1fr; gap: 2px var(--mm-space-3); }
    .row + .row { border-top: var(--mm-border-width) solid var(--mm-border); padding-top: var(--mm-space-3); }
    dt, .dt { grid-column: 1 / -1; font-size: var(--mm-text-sm); font-weight: var(--mm-weight-label); }
    dd, .dd { margin: 0; min-width: 0; display: flex; flex-direction: column; font-size: var(--mm-text-sm); overflow-wrap: anywhere; }
    .who { font-size: var(--mm-text-xs); color: var(--mm-text-muted); }
    .none { color: var(--mm-text-muted); }
    .arrive { animation: arrive 180ms var(--mm-ease); }
    @keyframes arrive { from { opacity: 0; } }
    .empty { margin: 0; font-size: var(--mm-text-sm); color: var(--mm-text-muted); }
    .form { display: flex; flex-direction: column; gap: var(--mm-space-3); }
    .field { display: flex; flex-direction: column; gap: var(--mm-space-1); font-size: var(--mm-text-sm); font-weight: var(--mm-weight-label); }
    .field .mm-input { background: var(--mm-bg); box-shadow: none; font-weight: 400; }
  `,
})
export class CoupleFactsComponent {
  readonly facts = input.required<readonly CoupleFact[]>();
  readonly partnerName = input.required<string>();
  readonly theirs = input<Record<string, string>>({});
  readonly mine = input<Record<string, string>>({});
  readonly maxLength = input(80);
  readonly disabled = input(false);
  /** As coisinhas ainda não chegaram: blocos no lugar e o botão de editar fica travado. */
  readonly loading = input(false);
  protected readonly state = pending(() => !this.loading());
  readonly editing = model(false);
  /** Não se chama `change`: o evento nativo do campo sobe com esse nome e chegaria junto. */
  readonly edit = output<FactChange>();
  /** Enter no teclado. */
  readonly save = output<void>();

  protected readonly id = `mm-facts-${nextId++}`;
  protected readonly shown = computed(() => this.facts().filter((f) => this.theirs()[f.id] || this.mine()[f.id]));
  protected readonly hasMine = computed(() => this.facts().some((f) => this.mine()[f.id]));
}
