import { ChangeDetectionStrategy, Component } from '@angular/core';

/**
 * Olhinhos espiando (mesmo jeito dos olhos do foguinho): piscam e olham em volta.
 * Só desenha; quem usa decide onde e quando aparecem. Movimento reduzido: parados.
 */
@Component({
  selector: 'mm-olhinhos',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <svg width="56" height="34" viewBox="0 0 40 24" aria-hidden="true">
      <g class="olhos">
        <ellipse class="esc" cx="12" cy="12" rx="7" ry="8.5" /><ellipse class="esc" cx="28" cy="12" rx="7" ry="8.5" />
        <g class="pup"><circle cx="12" cy="10" r="3.6" /><circle cx="28" cy="10" r="3.6" /></g>
      </g>
    </svg>
  `,
  styles: `
    :host { display: inline-flex; flex: none; }
    svg { overflow: visible; }
    /* Contorno escuro: no tema claro o branco some no fundo. */
    .esc { fill: #fff; stroke: #2b2135; stroke-width: 1.4; }
    .pup { fill: #2b2135; animation: olha 5s ease-in-out infinite; }
    .olhos { transform-origin: 20px 12px; animation: pisca 4s infinite; }
    @keyframes pisca { 0%, 92%, 100% { transform: scaleY(1); } 95% { transform: scaleY(0.1); } }
    @keyframes olha { 0%, 30% { transform: translate(0, 0); } 40%, 60% { transform: translate(2.4px, 0.6px); } 70%, 90% { transform: translate(-2.4px, 0.6px); } }
    @media (prefers-reduced-motion: reduce) { .olhos, .pup { animation: none; } }
  `,
})
export class OlhinhosComponent {}
