import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { ButtonComponent, Relation, RELATION_LABEL } from '../../lib/ui';
import { AuthService } from '../core/auth/auth.service';
import { DataService, inviteUrl, UserLookup } from '../core/data.service';
import { ToastService } from '../core/toast.service';

type Mode = 'usuario' | 'link';

/** Adicionar pessoa: pelo nome de usuário (pedido) ou por link (convite). */
@Component({
  selector: 'mm-convidar-page',
  imports: [ButtonComponent, NgTemplateOutlet],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (sentTo(); as u) {
      <div class="mm-page">
        <h1 class="mm-h1">Pedido enviado</h1>
        <p class="mm-muted">
          Quando <strong>{{ u.name }}</strong> ({{ '@' + u.username }}) aceitar, vocês ficam conectados como
          <strong>{{ relationLabel(relation()).toLowerCase() }}</strong>.
        </p>
        <mm-button size="lg" [block]="true" (click)="router.navigate(['/pessoas'])">Ver em Pessoas</mm-button>
        <mm-button variant="ghost" [block]="true" (click)="again()">Adicionar outra pessoa</mm-button>
      </div>
    } @else if (code()) {
      <div class="mm-page">
        <h1 class="mm-h1">Convite criado</h1>
        <p class="mm-muted">Manda esse link pra <strong>{{ name() }}</strong>. Vale por 7 dias e só pode ser usado uma vez.</p>
        <div class="link">{{ link() }}</div>
        <mm-button size="lg" [block]="true" (click)="copy()">Copiar link</mm-button>
        <mm-button variant="secondary" size="lg" [block]="true" (click)="router.navigate(['/pessoas'])">Ver em Pessoas</mm-button>
        <mm-button variant="ghost" [block]="true" (click)="again()">Adicionar outra pessoa</mm-button>
      </div>
    } @else {
      <div class="mm-page">
        <h1 class="mm-h1">Adicionar pessoa</h1>

        <div class="seg" role="group" aria-label="Como adicionar">
          <button type="button" [attr.aria-pressed]="mode() === 'usuario'" (click)="mode.set('usuario')">Pelo usuário</button>
          <button type="button" [attr.aria-pressed]="mode() === 'link'" (click)="mode.set('link')">Por link</button>
        </div>

        @if (mode() === 'usuario') {
          <form class="mm-field" (submit)="search($event)">
            <label class="mm-label" for="usuario">Nome de usuário da pessoa</label>
            <div class="search">
              <input id="usuario" class="mm-input" placeholder="@usuario" autocomplete="off" autocapitalize="none"
                spellcheck="false" maxlength="21" enterkeyhint="search"
                [value]="query()" (input)="onQuery($any($event.target).value)" />
              <mm-button type="submit" variant="secondary" [loading]="searching()" [disabled]="!query().trim()">Buscar</mm-button>
            </div>
            @if (auth.user(); as me) {
              <span class="mm-muted" style="font-size:var(--mm-text-xs)">Seu usuário é <strong>{{ '@' + me.username }}</strong>. Passa ele pra pessoa te achar também.</span>
            }
          </form>

          @if (searched()) {
            @if (found(); as u) {
              <section class="box" aria-live="polite">
                <div class="who">
                  <span class="avatar" aria-hidden="true">{{ u.name.charAt(0).toUpperCase() }}</span>
                  <span style="min-width:0">
                    <strong>{{ u.name }}</strong>
                    <span class="mm-muted handle">{{ '@' + u.username }}</span>
                  </span>
                </div>
                @switch (u.status) {
                  @case ('self') { <span class="mm-muted">Esse é você 🙂</span> }
                  @case ('connected') {
                    <span class="mm-muted">Vocês já estão conectados.</span>
                    <mm-button variant="secondary" [block]="true" (click)="router.navigate(['/pessoas', u.id])">Ver {{ u.name }}</mm-button>
                  }
                  @case ('sent') {
                    <span class="mm-muted">Você já mandou um pedido. Agora é esperar {{ u.name }} aceitar.</span>
                  }
                  @case ('received') {
                    <span class="mm-muted">{{ u.name }} já te mandou um pedido!</span>
                    <mm-button [block]="true" [loading]="busy()" (click)="acceptFound(u)">Aceitar pedido</mm-button>
                  }
                }
              </section>
              @if (u.status === 'available') {
                <ng-container *ngTemplateOutlet="relationPicker" />
                <mm-button size="lg" [block]="true" [loading]="busy()" (click)="send(u)">Enviar pedido</mm-button>
              }
            } @else {
              <p class="mm-muted" aria-live="polite">Ninguém com o usuário <strong>{{ '@' + cleanQuery() }}</strong>. Confere se tá escrito certinho.</p>
            }
          }
        } @else {
          <form class="mm-page-inner" (submit)="createLink($event)">
            <div class="mm-field">
              <label class="mm-label" for="nome">Como você chama essa pessoa?</label>
              <input id="nome" class="mm-input" placeholder="Ex.: Lucas, mozão, Ana" autocomplete="off" maxlength="60"
                [value]="name()" (input)="name.set($any($event.target).value)" />
              <span class="mm-muted" style="font-size:var(--mm-text-xs)">Só você vê esse apelido. Bom pra quem ainda não tem conta.</span>
            </div>
            <ng-container *ngTemplateOutlet="relationPicker" />
            <mm-button size="lg" type="submit" [block]="true" [loading]="busy()" [disabled]="!name().trim()">Criar convite</mm-button>
          </form>
        }

        <ng-template #relationPicker>
          <fieldset class="opts">
            <legend class="mm-label">Tipo de relação</legend>
            @for (o of options; track o.id) {
              <label class="opt" [class.on]="relation() === o.id">
                <input type="radio" name="rel" [value]="o.id" [checked]="relation() === o.id" (change)="relation.set(o.id)" />
                <span>
                  <strong>{{ o.title }}</strong>
                  <span class="mm-muted">{{ o.desc }}</span>
                </span>
              </label>
            }
          </fieldset>
          <p class="mm-muted" style="font-size:var(--mm-text-xs)">Aceitar conta como a confirmação da outra pessoa. Depois, qualquer um pode propor mudar.</p>
        </ng-template>
      </div>
    }
  `,
  styles: `
    .mm-page-inner { display: flex; flex-direction: column; gap: var(--mm-space-4); }
    .seg { display: grid; grid-template-columns: 1fr 1fr; gap: 4px; padding: 4px; border-radius: var(--mm-radius-md); background: var(--mm-surface); border: var(--mm-border-width) solid var(--mm-border); }
    .seg button {
      min-height: var(--mm-touch); border: 0; border-radius: calc(var(--mm-radius-md) - 4px); background: transparent;
      color: var(--mm-text-muted); font: inherit; font-weight: 700; font-size: var(--mm-text-sm); cursor: pointer;
    }
    .seg button[aria-pressed='true'] { background: var(--mm-bg); color: var(--mm-text); box-shadow: 0 1px 3px rgba(0, 0, 0, 0.12); }
    .search { display: flex; gap: var(--mm-space-2); align-items: stretch; }
    .search .mm-input { flex: 1; min-width: 0; }
    .box {
      display: flex; flex-direction: column; gap: var(--mm-space-3); padding: var(--mm-space-4);
      border-radius: var(--mm-radius-md); background: var(--mm-surface); border: var(--mm-border-width) solid var(--mm-border);
    }
    .who { display: flex; align-items: center; gap: var(--mm-space-3); }
    .who > span:last-child { display: flex; flex-direction: column; }
    .handle { font-size: var(--mm-text-sm); overflow: hidden; text-overflow: ellipsis; }
    .avatar {
      width: 44px; height: 44px; border-radius: 50%; flex-shrink: 0; display: grid; place-items: center;
      font-family: var(--mm-font-heading); font-weight: 600; font-size: 1.25rem;
      background: var(--mm-primary); color: var(--mm-on-primary);
    }
    .opts { border: 0; margin: 0; padding: 0; display: flex; flex-direction: column; gap: var(--mm-space-3); }
    .opts legend { padding: 0; margin-bottom: var(--mm-space-3); }
    .opt {
      display: flex; gap: var(--mm-space-3); align-items: flex-start; cursor: pointer;
      padding: var(--mm-space-4); border-radius: var(--mm-radius-md);
      border: var(--mm-border-width) solid var(--mm-border); background: var(--mm-surface);
    }
    .opt.on { border-color: var(--mm-primary); box-shadow: inset 0 0 0 1px var(--mm-primary); }
    .opt input { width: 20px; height: 20px; margin: 2px 0 0; accent-color: var(--mm-primary); }
    .opt > span { display: flex; flex-direction: column; gap: 2px; }
    .link {
      padding: var(--mm-space-4); border-radius: var(--mm-radius-md); border: var(--mm-border-width) dashed var(--mm-border-strong);
      font-weight: 700; font-size: var(--mm-text-sm); word-break: break-all; user-select: all;
    }
  `,
})
export class ConvidarPage {
  private readonly data = inject(DataService);
  private readonly toast = inject(ToastService);
  protected readonly auth = inject(AuthService);
  protected readonly router = inject(Router);

  protected readonly mode = signal<Mode>('usuario');
  protected readonly relation = signal<Relation>('amizade');
  protected readonly busy = signal(false);

  // Pelo usuário
  protected readonly query = signal('');
  protected readonly cleanQuery = computed(() => this.query().trim().replace(/^@/, '').toLowerCase());
  protected readonly searching = signal(false);
  protected readonly searched = signal(false);
  protected readonly found = signal<UserLookup | null>(null);
  protected readonly sentTo = signal<UserLookup | null>(null);

  // Por link
  protected readonly name = signal('');
  protected readonly code = signal<string | null>(null);
  protected readonly link = computed(() => (this.code() ? inviteUrl(this.code()!) : ''));

  protected readonly options: { id: Relation; title: string; desc: string }[] = [
    { id: 'namoro', title: RELATION_LABEL.namoro, desc: 'Carinho, atenção, comida + parte íntima' },
    { id: 'amizade', title: RELATION_LABEL.amizade, desc: 'Carinho, conversa, presente e rolê' },
  ];
  protected relationLabel = (r: Relation) => RELATION_LABEL[r];

  protected onQuery(v: string): void {
    this.query.set(v);
    // Mudou o texto: o resultado anterior não vale mais.
    this.searched.set(false);
    this.found.set(null);
  }

  protected async search(ev: Event): Promise<void> {
    ev.preventDefault();
    if (!this.query().trim() || this.searching()) return;
    this.searching.set(true);
    try {
      this.found.set(await this.data.findUser(this.query()));
      this.searched.set(true);
    } catch {
      this.toast.show('Não deu pra buscar agora. Tenta de novo?');
    } finally {
      this.searching.set(false);
    }
  }

  protected async send(u: UserLookup): Promise<void> {
    if (this.busy()) return;
    this.busy.set(true);
    try {
      await this.data.sendRequest(u, this.relation());
      this.sentTo.set(u);
    } catch {
      this.toast.show('Não deu pra mandar o pedido agora');
    } finally {
      this.busy.set(false);
    }
  }

  protected async acceptFound(u: UserLookup): Promise<void> {
    this.busy.set(true);
    try {
      const id = await this.data.acceptRequest(u.id);
      this.toast.show('Conectados!');
      await this.router.navigate(['/pessoas', id]);
    } catch (e) {
      this.toast.show((e as Error).message || 'Não deu pra aceitar agora');
    } finally {
      this.busy.set(false);
    }
  }

  protected async createLink(ev: Event): Promise<void> {
    ev.preventDefault();
    const n = this.name().trim();
    if (!n || this.busy()) return;
    this.busy.set(true);
    try {
      this.code.set(await this.data.createInvite(n, this.relation()));
    } catch {
      this.toast.show('Não deu pra criar o convite agora');
    } finally {
      this.busy.set(false);
    }
  }

  protected async copy(): Promise<void> {
    try {
      await navigator.clipboard.writeText(this.link());
      this.toast.show('Link copiado');
    } catch {
      this.toast.show('Não deu pra copiar aqui. Seleciona o link e copia.');
    }
  }

  protected again(): void {
    this.name.set('');
    this.code.set(null);
    this.sentTo.set(null);
    this.onQuery('');
  }
}
