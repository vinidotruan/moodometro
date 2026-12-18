import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { litIndex, PULL_TIMEOUT_MS, PULL_TRIGGER, pullAngle, PullRefreshComponent, resist } from '..';

@Component({
  imports: [PullRefreshComponent],
  template: `
    <mm-pull-refresh [enabled]="enabled()" [action]="action" (failed)="failed = failed + 1" (refreshed)="done = done + 1" />
    <div class="paper"></div>
    <input type="range" />
    <p class="list">lista</p>
  `,
})
class Host {
  readonly enabled = signal(true);
  calls = 0;
  failed = 0;
  done = 0;
  result: Promise<void> = Promise.resolve();
  readonly action = () => { this.calls++; return this.result; };
}

/** jsdom não monta Touch: o evento leva só o que o componente lê (touches[0].clientX/Y). */
function touch(type: string, target: Element, x = 0, y = 0): Event {
  const e = new Event(type, { bubbles: true, cancelable: true });
  const list = type === 'touchend' ? [] : [{ clientX: x, clientY: y }];
  Object.defineProperty(e, 'touches', { value: list });
  target.dispatchEvent(e);
  return e;
}

/** Puxa de (x, 0) até (x + dx, dy) em passos e solta. */
function pull(target: Element, dy: number, dx = 0): Event[] {
  touch('touchstart', target, 0, 0);
  const moves = [0.25, 0.5, 1].map((k) => touch('touchmove', target, dx * k, dy * k));
  touch('touchend', target);
  return moves;
}

describe('puxar para recarregar', () => {
  let f: ReturnType<typeof TestBed.createComponent<Host>>;
  let host: Host;
  let pr: HTMLElement;
  const q = (s: string) => (f.nativeElement as HTMLElement).querySelector(s)!;
  const flush = async () => { await Promise.resolve(); await Promise.resolve(); f.detectChanges(); };

  beforeEach(() => {
    vi.useFakeTimers();
    f = TestBed.createComponent(Host);
    host = f.componentInstance;
    f.detectChanges();
    pr = q('mm-pull-refresh') as HTMLElement;
  });
  afterEach(() => {
    f.destroy();
    vi.useRealTimers();
  });

  it('o ponteiro sai do "choroso" e chega no "alegre" no ponto de soltar, como na abertura', () => {
    expect(pullAngle(0)).toBe(-62.5);
    expect(pullAngle(PULL_TRIGGER)).toBe(12.5);
    expect(pullAngle(PULL_TRIGGER * 2)).toBe(12.5);
    expect(litIndex(-62.5)).toBe(0);
    expect(litIndex(12.5)).toBe(3);
    expect(resist(1000)).toBeLessThanOrEqual(140);
  });

  it('puxando até o ponto e soltando, recarrega; quando chega, o medidor sai', async () => {
    const moves = pull(q('.list'), 400);
    expect(moves.every((e) => e.defaultPrevented)).toBe(true);
    f.detectChanges();
    expect(host.calls).toBe(1);
    expect(pr.classList.contains('refreshing')).toBe(true);
    await flush();
    expect(pr.classList.contains('done')).toBe(true);
    expect(host.done).toBe(1);
    vi.advanceTimersByTime(400);
    f.detectChanges();
    expect(pr.classList.contains('leaving')).toBe(true);
    vi.advanceTimersByTime(200);
    f.detectChanges();
    expect(pr.classList.contains('idle')).toBe(true);
  });

  it('soltando antes do ponto, não recarrega', () => {
    pull(q('.list'), 60);
    f.detectChanges();
    expect(host.calls).toBe(0);
    expect(pr.classList.contains('idle')).toBe(true);
  });

  it('não mexe no desenho, na barrinha nem em quem rola para o lado', () => {
    pull(q('.paper'), 400);
    pull(q('input'), 400);
    const sideways = pull(q('.list'), 120, 300);
    f.detectChanges();
    expect(host.calls).toBe(0);
    expect(sideways.some((e) => e.defaultPrevented)).toBe(false);
  });

  it('com a página rolada, puxar é só rolar', () => {
    Object.defineProperty(window, 'scrollY', { value: 200, configurable: true });
    pull(q('.list'), 400);
    Object.defineProperty(window, 'scrollY', { value: 0, configurable: true });
    expect(host.calls).toBe(0);
  });

  it('desligado, não recarrega e devolve o "puxar" do navegador', () => {
    expect(document.documentElement.style.overscrollBehaviorY).toBe('contain');
    host.enabled.set(false);
    f.detectChanges();
    expect(document.documentElement.style.overscrollBehaviorY).toBe('');
    pull(q('.list'), 400);
    expect(host.calls).toBe(0);
  });

  it('sem resposta em 8 s, desiste e avisa uma vez', async () => {
    host.result = new Promise(() => undefined);
    pull(q('.list'), 400);
    vi.advanceTimersByTime(PULL_TIMEOUT_MS);
    await flush();
    expect(host.failed).toBe(1);
    expect(host.done).toBe(0);
    expect(pr.classList.contains('leaving')).toBe(true);
  });

  it('se falhar, avisa e sai', async () => {
    host.result = Promise.reject(new Error('rede'));
    host.result.catch(() => undefined);
    pull(q('.list'), 400);
    await flush();
    expect(host.failed).toBe(1);
  });
});
