import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { Router } from '@angular/router';
import { ButtonComponent, DrawingComponent, DrawingPadComponent } from '../../lib/ui';
import { bothConfirmed, DataService, intimateOpen } from '../core/data.service';
import { UpdateService } from '../core/update.service';
import { AskService } from '../core/ask.service';
import { HapticsService } from '../core/haptics.service';
import { sendProblem } from '../core/offense';
import { ToastService } from '../core/toast.service';

/** Demorou mais que isto, é falta de internet: o banco guarda o pedido e manda quando ela voltar. */
const SLOW_MS = 8000;

/** Desenhar com o dedo e mandar pro par ou pra uma amizade. O desenho vira um recado no mural, com as mesmas regras de quem vê. */
@Component({
  selector: 'mm-desenho-page',
  imports: [ButtonComponent, DrawingComponent, DrawingPadComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <main class="sheet">
      <header>
        <button type="button" class="back" aria-label="Voltar" (click)="back()">
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 5l-7 7 7 7" /></svg>
        </button>
        <h1 class="mm-h1">Desenho</h1>
      </header>

      @if (sent(); as d) {
        <mm-drawing class="done" [value]="d" label="Seu desenho" />
        <p class="ok" role="status">
          <strong>Desenho mandado 💜</strong>
          {{ friend() ? 'Ele já está no mural de vocês.' : 'Ele já está no mural. O widget do seu par pode levar um tempo para atualizar.' }}
        </p>
        <mm-button size="lg" [block]="true" (click)="sent.set(null)">Fazer outro</mm-button>
        <mm-button variant="secondary" size="lg" [block]="true" (click)="toMural()">Ver no mural</mm-button>
      } @else if (open()) {
        <mm-drawing-pad [inert]="sending()" (changed)="drawing.set($event)" />
        <mm-button size="lg" [block]="true" [disabled]="!drawing()" [loading]="sending()" (click)="send()">Mandar para {{ friend() ? person()!.name : 'seu par' }}</mm-button>
        <p class="foot" role="status">
          {{ slow() ? 'Sem internet agora. Deixe esta tela aberta: o desenho vai assim que ela voltar.' : 'No app, só vocês dois veem. Some em 30 dias.' }}
        </p>
      } @else if (data.loading()) {
        <p class="foot" role="status">Abrindo o papel…</p>
      } @else {
        <p class="ok">O desenho abre quando vocês dois confirmarem {{ friend() ? 'a amizade' : 'o namoro' }}.</p>
        <mm-button variant="secondary" size="lg" [block]="true" (click)="back()">Voltar</mm-button>
      }
    </main>
  `,
  styles: `
    :host { display: block; }
    /* A largura segue a altura da tela: o papel e o botão de mandar cabem juntos, sem rolar. */
    .sheet {
      box-sizing: border-box; min-height: var(--mm-screen-h); margin: 0 auto;
      width: 100%; max-width: clamp(306px, calc(var(--mm-screen-h) - 350px), 560px);
      display: flex; flex-direction: column; gap: var(--mm-space-3);
      padding: var(--mm-space-3) var(--mm-space-4) calc(var(--mm-space-3) + env(safe-area-inset-bottom));
    }
    header { display: flex; align-items: center; gap: var(--mm-space-1); }
    h1 { margin: 0; }
    .back {
      width: var(--mm-touch); height: var(--mm-touch); margin-left: calc(-1 * var(--mm-space-3)); padding: 0; border: 0; border-radius: 50%;
      display: grid; place-items: center; background: none; color: var(--mm-text); cursor: pointer;
    }
    .done { border-radius: var(--mm-radius-md); border-color: var(--mm-border-strong); }
    .ok { margin: 0; padding: var(--mm-space-3) var(--mm-space-4); border-radius: var(--mm-radius-sm); background: var(--mm-surface-raised); font-size: var(--mm-text-sm); }
    .ok strong { display: block; font-size: var(--mm-text-md); }
    .foot { margin: 0; text-align: center; font-size: var(--mm-text-xs); color: var(--mm-text-muted); }
  `,
})
export class DesenhoPage {
  /** De quem é o mural, do namoro ou da amizade. Sem ele (toque no widget), o primeiro namoro confirmado. */
  readonly id = input<string>();
  protected readonly data = inject(DataService);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);
  private readonly ask = inject(AskService);
  private readonly haptics = inject(HapticsService);

  protected readonly person = computed(() => {
    const id = this.id();
    return this.data.people().find((p) => !p.pending && (id ? p.id === id : intimateOpen(p)));
  });
  protected readonly friend = computed(() => this.person()?.relation === 'amizade');
  private readonly partner = computed(() => {
    const p = this.person();
    return p && bothConfirmed(p) ? p.id : undefined;
  });
  protected readonly open = computed(() => this.partner() !== undefined);
  protected readonly drawing = signal('');
  protected readonly sending = signal(false);
  protected readonly slow = signal(false);
  /** O desenho que acabou de ir. */
  protected readonly sent = signal<string | null>(null);

  constructor() {
    // Desenho começado e ainda não mandado: a versão nova do site espera.
    inject(UpdateService).hold(() => this.drawing() !== '' || this.sending());
  }

  protected async send(): Promise<void> {
    const drawing = this.drawing();
    const partner = this.partner();
    if (!drawing || !partner || this.sending()) return;
    this.sending.set(true);
    const timer = setTimeout(() => this.slow.set(true), SLOW_MS);
    try {
      await this.data.postToMural(partner, '', null, null, drawing);
      this.drawing.set('');
      this.sent.set(drawing);
      this.haptics.success();
    } catch (e) {
      this.toast.show(sendProblem(e, 'Não deu pra mandar agora. O desenho continua aqui.'));
    } finally {
      clearTimeout(timer);
      this.slow.set(false);
      this.sending.set(false);
    }
  }

  canLeave(): boolean | Promise<boolean> {
    if (!this.drawing() || !this.open()) return true;
    return this.ask.confirm(this.sending() ? 'O desenho ainda não foi. Sair mesmo assim?' : 'Sair sem mandar o desenho? Ele não fica guardado.', 'Sair');
  }

  protected back(): void {
    if (history.length > 1) history.back();
    else this.toMural();
  }

  protected toMural(): void {
    const id = this.partner() ?? this.id();
    this.router.navigate(id ? ['/pessoas', id] : ['/hoje'], { replaceUrl: true });
  }
}
