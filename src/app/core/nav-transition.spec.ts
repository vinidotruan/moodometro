import type { ActivatedRouteSnapshot, ViewTransitionInfo } from '@angular/router';
import { direction, drillTransition, routePath, tabsSlideAlong } from './nav-transition';

/** Monta a cadeia de rotas do jeito que o roteador entrega: raiz sem caminho, depois os filhos. */
function snapshot(...paths: string[]): ActivatedRouteSnapshot {
  let child: unknown = null;
  for (const path of [...paths].reverse()) child = { routeConfig: { path }, firstChild: child };
  return { routeConfig: null, firstChild: child } as ActivatedRouteSnapshot;
}

function fakeTransition() {
  let finish!: () => void;
  const finished = new Promise<void>((resolve) => (finish = resolve));
  const transition = { finished, skipTransition: vi.fn() };
  return { transition: transition as unknown as ViewTransition, skip: transition.skipTransition, finish };
}

function info(transition: ViewTransition, from: string[], to: string[]): ViewTransitionInfo {
  return { transition, from: snapshot(...from), to: snapshot(...to) } as ViewTransitionInfo;
}

function reducedMotion(on: boolean): void {
  vi.stubGlobal('matchMedia', () => ({ matches: on }));
}

describe('nav-transition', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    delete document.documentElement.dataset['mmNav'];
    delete document.documentElement.dataset['mmNavTabs'];
  });

  it('só dá sentido pra entrar numa tela de dentro e voltar dela', () => {
    expect(direction('pessoas', 'pessoas/:id')).toBe('abrir');
    expect(direction('pessoas/:id', 'pessoas')).toBe('voltar');
    expect(direction('pessoas/:id', 'janela')).toBe('abrir');
    expect(direction('janela', 'pessoas/:id')).toBe('voltar');
    expect(direction('perfil', 'excluir-conta')).toBe('abrir');
    expect(direction('excluir-conta', 'perfil')).toBe('voltar');
  });

  it('troca de aba e atalhos entre telas sem relação não têm sentido', () => {
    expect(direction('hoje', 'pessoas')).toBeNull();
    expect(direction('pessoas', 'perfil')).toBeNull();
    expect(direction('pessoas/:id', 'pessoas/:id')).toBeNull();
    expect(direction('janela', 'hoje')).toBeNull();
    expect(direction('pessoas/:id', 'hoje')).toBeNull();
  });

  it('a barra de abas só desliza junto quando um dos lados não tem barra', () => {
    expect(tabsSlideAlong('pessoas', 'pessoas/:id')).toBe(false);
    expect(tabsSlideAlong('pessoas/:id', 'janela')).toBe(true);
    expect(tabsSlideAlong('janela', 'pessoas/:id')).toBe(true);
    expect(tabsSlideAlong('excluir-conta', 'perfil')).toBe(true);
  });

  it('marca no <html> que a barra vai junto e tira a marca no fim', async () => {
    reducedMotion(false);
    const t = fakeTransition();
    drillTransition(info(t.transition, ['', 'pessoas/:id'], ['janela']));
    expect(document.documentElement.dataset['mmNavTabs']).toBe('junto');
    t.finish();
    await t.transition.finished;
    await Promise.resolve();
    expect(document.documentElement.dataset['mmNavTabs']).toBeUndefined();

    const inside = fakeTransition();
    drillTransition(info(inside.transition, ['', 'pessoas'], ['', 'pessoas/:id']));
    expect(document.documentElement.dataset['mmNavTabs']).toBeUndefined();
  });

  it('junta o caminho das rotas pulando as que não têm caminho', () => {
    expect(routePath(snapshot('', 'pessoas'))).toBe('pessoas');
    expect(routePath(snapshot('', 'pessoas/:id'))).toBe('pessoas/:id');
    expect(routePath(snapshot())).toBe('');
  });

  it('marca o sentido no <html> e tira a marca quando o movimento acaba', async () => {
    reducedMotion(false);
    const t = fakeTransition();
    drillTransition(info(t.transition, ['', 'pessoas'], ['', 'pessoas/:id']));
    expect(document.documentElement.dataset['mmNav']).toBe('abrir');
    expect(t.skip).not.toHaveBeenCalled();
    t.finish();
    await t.transition.finished;
    await Promise.resolve();
    expect(document.documentElement.dataset['mmNav']).toBeUndefined();
  });

  it('troca de aba pula o movimento', () => {
    reducedMotion(false);
    const t = fakeTransition();
    drillTransition(info(t.transition, ['', 'hoje'], ['', 'pessoas']));
    expect(t.skip).toHaveBeenCalledOnce();
    expect(document.documentElement.dataset['mmNav']).toBeUndefined();
  });

  it('movimento reduzido pula até a ida e a volta', () => {
    reducedMotion(true);
    const t = fakeTransition();
    drillTransition(info(t.transition, ['', 'pessoas/:id'], ['', 'pessoas']));
    expect(t.skip).toHaveBeenCalledOnce();
    expect(document.documentElement.dataset['mmNav']).toBeUndefined();
  });

  it('uma troca nova no meio fica com a marca dela', async () => {
    reducedMotion(false);
    const first = fakeTransition();
    const second = fakeTransition();
    drillTransition(info(first.transition, ['', 'pessoas'], ['', 'pessoas/:id']));
    drillTransition(info(second.transition, ['', 'pessoas/:id'], ['', 'pessoas']));
    first.finish();
    await first.transition.finished;
    await Promise.resolve();
    expect(document.documentElement.dataset['mmNav']).toBe('voltar');
  });
});
