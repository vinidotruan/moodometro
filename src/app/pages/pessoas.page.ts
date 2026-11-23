import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { ButtonComponent, PersonCardComponent, RELATION_LABEL } from '../../lib/ui';
import { DataService, FriendRequest, Person, relativeTime } from '../core/data.service';
import { ToastService } from '../core/toast.service';

@Component({
  selector: 'mm-pessoas-page',
  imports: [PersonCardComponent, ButtonComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="mm-page">
      <h1 class="mm-h1">Pessoas</h1>

      @if (data.requests().length) {
        <section class="mm-field" aria-labelledby="pedidos">
          <h2 class="mm-h2" id="pedidos" style="font-size:var(--mm-text-md)">Pedidos pra você</h2>
          @for (r of data.requests(); track r.id) {
            <div class="req">
              <div class="who">
                <span class="avatar" aria-hidden="true">{{ r.name.charAt(0).toUpperCase() }}</span>
                <span class="txt">
                  <strong>{{ r.name }}</strong>
                  <span class="mm-muted small">{{ '@' + r.username }} · quer {{ relation(r) }}{{ rel(r.when) ? ' · ' + rel(r.when) : '' }}</span>
                </span>
              </div>
              <div class="mm-row">
                <mm-button [loading]="busy() === r.id" [disabled]="!!busy()" (click)="accept(r)">Aceitar</mm-button>
                <mm-button variant="ghost" [disabled]="!!busy()" (click)="decline(r)">Recusar</mm-button>
              </div>
            </div>
          }
        </section>
      }

      <p class="mm-muted">Como tá todo mundo hoje</p>
      @if (data.loading() && data.people().length === 0) {
        <p class="mm-muted">Carregando…</p>
      } @else if (data.people().length === 0) {
        <p class="mm-muted">Ninguém por aqui ainda. Adiciona alguém pelo nome de usuário!</p>
      }
      @for (p of data.people(); track p.id) {
        <mm-person-card
          [name]="p.name"
          [relation]="p.relation"
          [mood]="p.mood"
          [topic]="p.topic"
          [emptyText]="emptyText(p)"
          [when]="rel(p.when)"
          (open)="router.navigate(['/pessoas', p.id])"
        />
      }
      <mm-button size="lg" variant="secondary" [block]="true" (click)="router.navigate(['/convidar'])">+ Adicionar pessoa</mm-button>
    </div>
  `,
  styles: `
    .req {
      display: flex; flex-direction: column; gap: var(--mm-space-3); padding: var(--mm-space-3) var(--mm-space-4);
      border-radius: var(--mm-radius-md); background: var(--mm-surface);
      border: var(--mm-border-width) solid var(--mm-primary);
    }
    .who { display: flex; align-items: center; gap: var(--mm-space-3); min-width: 0; }
    .txt { display: flex; flex-direction: column; min-width: 0; }
    .small { font-size: var(--mm-text-xs); }
    .avatar {
      width: 44px; height: 44px; border-radius: 50%; flex-shrink: 0; display: grid; place-items: center;
      font-family: var(--mm-font-heading); font-weight: 600; font-size: 1.25rem;
      background: var(--mm-primary); color: var(--mm-on-primary);
    }
  `,
})
export class PessoasPage {
  protected readonly data = inject(DataService);
  protected readonly router = inject(Router);
  private readonly toast = inject(ToastService);
  protected readonly rel = relativeTime;
  /** id do pedido sendo respondido agora. */
  protected readonly busy = signal<string | null>(null);

  protected relation(r: FriendRequest): string {
    return RELATION_LABEL[r.relation].toLowerCase();
  }

  protected emptyText(p: Person): string {
    if (!p.pending) return 'Ainda não marcou o humor hoje';
    return p.inviteCode ? 'Convite enviado, esperando aceitar' : `Pedido enviado pra @${p.username}, esperando aceitar`;
  }

  protected async accept(r: FriendRequest): Promise<void> {
    this.busy.set(r.id);
    try {
      const id = await this.data.acceptRequest(r.id);
      this.toast.show(`Você e ${r.name} estão conectados!`);
      await this.router.navigate(['/pessoas', id]);
    } catch (e) {
      this.toast.show((e as Error).message || 'Não deu pra aceitar agora');
    } finally {
      this.busy.set(null);
    }
  }

  protected async decline(r: FriendRequest): Promise<void> {
    this.busy.set(r.id);
    try {
      await this.data.declineRequest(r.id);
      this.toast.show('Pedido recusado');
    } catch {
      this.toast.show('Não deu certo agora. Tenta de novo?');
    } finally {
      this.busy.set(null);
    }
  }
}
