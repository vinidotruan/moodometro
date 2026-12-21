import { Component, effect, inject, Injector } from '@angular/core';
import { Capacitor } from '@capacitor/core';
import { Router, RouterOutlet } from '@angular/router';
import { AskDialogComponent } from './components/ask-dialog.component';
import { APP_CONFIG } from './core/config';
import { KeysService } from './core/e2e/keys.service';
import { MinVersionService } from './core/min-version.service';
import { InstallService } from './core/install.service';
import { ThemeService } from './core/theme.service';
import { UpdateService } from './core/update.service';

const NO_KEY_NEEDED = /^\/(chave|entrar|excluir-conta)/;

@Component({
  imports: [AskDialogComponent, RouterOutlet],
  selector: 'app-root',
  template: `
    @if (testLabel) {
      <p class="test">{{ testLabel }}: só dados de teste</p>
    }
    <router-outlet />
    <mm-ask-dialog />
    @if (update.ready()) {
      <div class="update" role="status">
        <span>Tem versão nova do app.</span>
        <button type="button" (click)="update.reload()">Atualizar</button>
      </div>
    }
    @if (minVersion.blocked()) {
      <div class="old" role="alertdialog" aria-modal="true" aria-labelledby="old-title">
        <h1 id="old-title">Atualize o app</h1>
        <p>Esta versão do Moodômetro saiu de uso. Baixe a nova e instale por cima: seus dados continuam lá.</p>
        <button type="button" (click)="minVersion.download()">Baixar a versão nova</button>
      </div>
    }
  `,
  styles: `
    .test {
      margin: 0;
      padding: var(--mm-space-1) var(--mm-space-4);
      background: var(--mm-text);
      color: var(--mm-bg);
      font-size: var(--mm-text-xs);
      font-weight: 700;
      text-align: center;
    }

    .update {
      position: fixed;
      top: calc(var(--mm-space-3) + env(safe-area-inset-top));
      left: 50%;
      transform: translateX(-50%);
      /* Sem isto o left: 50% limita a largura à metade da tela e o texto quebra em 3 linhas. */
      width: max-content;
      max-width: calc(100vw - 2 * var(--mm-space-4));
      z-index: 20;
      display: flex;
      align-items: center;
      gap: var(--mm-space-3);
      padding: var(--mm-space-2) var(--mm-space-4);
      background: var(--mm-text);
      color: var(--mm-bg);
      border-radius: var(--mm-radius-pill);
      font-size: var(--mm-text-sm);
      font-weight: 700;
    }

    .update button {
      min-height: var(--mm-touch);
      padding: 0 var(--mm-space-2);
      border: 0;
      background: transparent;
      color: inherit;
      text-decoration: underline;
      font: inherit;
      cursor: pointer;
    }

    .old {
      position: fixed;
      inset: 0;
      z-index: 30;
      display: flex;
      flex-direction: column;
      justify-content: center;
      gap: var(--mm-space-4);
      padding: var(--mm-space-6) var(--mm-space-4);
      background: var(--mm-bg);
      color: var(--mm-text);
      text-align: center;
    }

    .old h1 {
      margin: 0;
      font-size: var(--mm-text-xl);
    }

    .old p {
      margin: 0;
    }

    .old button {
      align-self: center;
      min-height: var(--mm-touch);
      padding: 0 var(--mm-space-5);
      border: 0;
      border-radius: var(--mm-radius-pill);
      background: var(--mm-text);
      color: var(--mm-bg);
      font: inherit;
      font-weight: 700;
      cursor: pointer;
    }
  `,
})
export class App {
  // Instancia cedo pra aplicar o tema antes da primeira tela.
  private readonly theme = inject(ThemeService);
  // E este pra não perder o evento de instalação, que o Chrome manda logo que a página abre.
  private readonly install = inject(InstallService);
  protected readonly testLabel = APP_CONFIG.testLabel;
  protected readonly update = inject(UpdateService);
  // APK abaixo da versão mínima: tela de atualizar por cima de tudo.
  protected readonly minVersion = inject(MinVersionService);

  constructor() {
    const keys = inject(KeysService);
    const router = inject(Router);
    // Recomeçou do zero em outro aparelho: a chave daqui deixa de valer com o app aberto. Na chegada, quem cuida é o guard.
    effect(() => {
      if (keys.state() === 'locked' && router.navigated && !NO_KEY_NEEDED.test(router.url)) {
        void router.navigate(['/chave'], { queryParams: { volta: router.url } });
      }
    });
    // Widgets da tela inicial só existem nos apps: no site este pedaço nem é baixado.
    const injector = inject(Injector);
    if (Capacitor.isNativePlatform()) import('./core/widget.service').then((m) => injector.get(m.WidgetService));
    if (Capacitor.getPlatform() === 'android') import('./core/back-button.service').then((m) => injector.get(m.BackButtonService));
  }
}
