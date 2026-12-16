import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { ButtonComponent, FeedComponent, PersonCardComponent, Relation, RELATION_LABEL } from '../../lib/ui';
import { ConnectionRequest, DataService, relativeTime } from '../core/data.service';
import { ReportDialogComponent, ReportTarget } from '../components/report-dialog.component';
import { HapticsService } from '../core/haptics.service';
import { ToastService } from '../core/toast.service';

@Component({
  selector: 'mm-pessoas-page',
  imports: [PersonCardComponent, FeedComponent, ButtonComponent, ReportDialogComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="mm-page">
      <h1 class="mm-h1">Pessoas</h1>
      <p class="mm-muted">Como tá todo mundo hoje</p>

      @if (data.incomingRequests().length) {
        <section class="requests" aria-labelledby="pedidos-recebidos">
          <h2 class="mm-h2" id="pedidos-recebidos">Pedidos recebidos</h2>
          @for (r of data.incomingRequests(); track r.id) {
            <div class="req">
              <p class="req-title"><strong>{{ r.fromName }}</strong>&ngsp;<span class="mm-muted">&#64;{{ r.fromUsername }}</span></p>
              <p class="mm-muted req-text">Quer se conectar como <strong>{{ relationLabel(r.relation) }}</strong> com você.</p>
              <div class="mm-row">
                <mm-button [loading]="busyId() === r.id" [disabled]="busyId() !== null && busyId() !== r.id" (click)="accept(r)">Aceitar</mm-button>
                <mm-button variant="secondary" [disabled]="busyId() !== null" (click)="decline(r)">Recusar</mm-button>
                <mm-button variant="ghost" [disabled]="busyId() !== null" (click)="block(r)">Bloquear</mm-button>
                <mm-button variant="ghost" [disabled]="busyId() !== null" (click)="reporting.set({ personId: r.fromUid, personName: r.fromName })">Denunciar</mm-button>
              </div>
            </div>
          }
        </section>
      }

      @if (data.feed().length) {
        <mm-feed [items]="data.feed()" (open)="router.navigate(['/pessoas', $event.personId])" />
      }

      @if (data.outgoingRequests().length) {
        <section class="requests" aria-labelledby="pedidos-enviados">
          <h2 class="mm-h2" id="pedidos-enviados">Pedidos enviados</h2>
          @for (r of data.outgoingRequests(); track r.id) {
            <div class="req req-row">
              <div>
                <p class="req-title"><strong>&#64;{{ r.toUsername }}</strong></p>
                <p class="mm-muted req-text">Como {{ relationLabel(r.relation) }} · aguardando resposta</p>
              </div>
              <mm-button variant="ghost" [disabled]="busyId() !== null" (click)="cancel(r)">Cancelar</mm-button>
            </div>
          }
        </section>
      }

      @if (data.loading() && data.people().length === 0) {
        <p class="mm-muted">Carregando…</p>
      } @else if (data.people().length === 0) {
        <p class="mm-muted">Ninguém por aqui ainda. Convida alguém!</p>
      }
      @if (data.feed().length) {
        <h2 class="mm-h2">Todo mundo</h2>
      }
      @for (p of data.people(); track p.id) {
        <mm-person-card
          [name]="p.name"
          [relation]="p.relation"
          [mood]="p.mood"
          [topic]="p.topic"
          [emptyText]="p.pending ? 'Convite enviado, esperando aceitar' : 'Ainda não marcou o humor hoje'"
          [when]="rel(p.when)"
          (open)="router.navigate(['/pessoas', p.id])"
        />
      }
      <mm-button size="lg" variant="secondary" [block]="true" (click)="router.navigate(['/convidar'])">+ Adicionar pessoa</mm-button>
      <mm-report-dialog [target]="reporting()" (closed)="reporting.set(null)"
        (sent)="toast.show($event.blocked ? 'Denúncia enviada e pessoa bloqueada' : 'Denúncia enviada')" />
    </div>
  `,
  styles: `
    .requests { display: flex; flex-direction: column; gap: var(--mm-space-3); }
    .req {
      display: flex; flex-direction: column; gap: var(--mm-space-2); padding: var(--mm-space-4);
      border-radius: var(--mm-radius-md); border: var(--mm-border-width) solid var(--mm-card-border);
      background: var(--mm-surface); box-shadow: var(--mm-shadow-md);
    }
    .req-row { flex-direction: row; align-items: center; justify-content: space-between; gap: var(--mm-space-3); }
    .req-title { margin: 0; }
    .req-text { margin: 0; font-size: var(--mm-text-sm); }
  `,
})
export class PessoasPage {
  protected readonly data = inject(DataService);
  protected readonly router = inject(Router);
  protected readonly toast = inject(ToastService);
  private readonly haptics = inject(HapticsService);
  protected readonly rel = relativeTime;
  protected readonly busyId = signal<string | null>(null);
  protected readonly relationLabel = (r: Relation) => RELATION_LABEL[r];

  protected async accept(r: ConnectionRequest): Promise<void> {
    if (this.busyId()) return;
    this.busyId.set(r.id);
    try {
      await this.data.acceptConnectionRequest(r.id);
      this.haptics.success();
      this.toast.show('Conexão aceita!');
      await this.router.navigate(['/pessoas', r.fromUid]);
    } catch (e) {
      this.toast.show(e instanceof Error && e.message ? e.message : 'Não deu pra aceitar agora');
    } finally {
      this.busyId.set(null);
    }
  }

  protected async decline(r: ConnectionRequest): Promise<void> {
    if (this.busyId()) return;
    this.busyId.set(r.id);
    try {
      await this.data.declineConnectionRequest(r.id);
      this.toast.show('Pedido recusado');
    } catch {
      this.toast.show('Não deu pra recusar agora. Tenta de novo?');
    } finally {
      this.busyId.set(null);
    }
  }

  protected readonly reporting = signal<ReportTarget | null>(null);

  protected async block(r: ConnectionRequest): Promise<void> {
    if (this.busyId() || !confirm(`Bloquear ${r.fromName} (@${r.fromUsername})? O pedido some e essa conta não consegue mais te adicionar.`)) return;
    this.busyId.set(r.id);
    try {
      await this.data.blockPerson(r.fromUid, `${r.fromName} (@${r.fromUsername})`);
      this.toast.show('Pessoa bloqueada');
    } catch {
      this.toast.show('Não deu pra bloquear agora. Tenta de novo?');
    } finally {
      this.busyId.set(null);
    }
  }

  protected async cancel(r: ConnectionRequest): Promise<void> {
    if (this.busyId()) return;
    this.busyId.set(r.id);
    try {
      await this.data.cancelConnectionRequest(r.id);
      this.toast.show('Pedido cancelado');
    } catch {
      this.toast.show('Não deu pra cancelar agora. Tenta de novo?');
    } finally {
      this.busyId.set(null);
    }
  }
}
