import { Component, inject } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { ThemeService } from './core/theme.service';
import { UpdateService } from './core/update.service';

@Component({
  imports: [RouterOutlet],
  selector: 'app-root',
  template: `
    <router-outlet />
    @if (update.ready()) {
      <div class="update" role="status">
        <span>Tem versão nova do app.</span>
        <button type="button" (click)="update.reload()">Atualizar</button>
      </div>
    }
  `,
  styles: `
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
  `,
})
export class App {
  // Instancia cedo pra aplicar o tema antes da primeira tela.
  private readonly theme = inject(ThemeService);
  protected readonly update = inject(UpdateService);
}
