import { TestBed } from '@angular/core/testing';
import { WantsTodayComponent } from './wants-today.component';
import { WantItem } from './wants-today.logic';

const WANTS: WantItem[] = [
  { id: 'carinho', label: 'Carinho', low: 'Menos', high: 'Mais' },
  { id: 'sexo', label: 'Sexo', low: 'Menos', high: 'Mais', intimate: true },
];

function criar(inputs: Record<string, unknown>) {
  const f = TestBed.createComponent(WantsTodayComponent);
  f.componentRef.setInput('name', 'Lucas');
  f.componentRef.setInput('wants', WANTS);
  for (const [k, v] of Object.entries(inputs)) f.componentRef.setInput(k, v);
  f.detectChanges();
  return { f, el: f.nativeElement as HTMLElement };
}

describe('mm-wants-today', () => {
  it('nada salvo: avisa que ainda não marcou', () => {
    const { el } = criar({ values: {} });
    expect(el.querySelector('h2')?.textContent).toContain('O que Lucas quer hoje');
    expect(el.textContent).toContain('Lucas ainda não marcou as barrinhas. Quando marcar, aparece aqui.');
  });

  it('carregando: esqueleto, nunca a frase de vazio', () => {
    const { el } = criar({ values: {}, loading: true });
    expect(el.querySelectorAll('mm-skeleton').length).toBeGreaterThan(0);
    expect(el.textContent).not.toContain('ainda não marcou');
    expect(el.querySelector('section')?.getAttribute('aria-busy')).toBe('true');
  });

  it('mostra a frase, a lista semântica e a hora da mudança', () => {
    const at = new Date().toISOString();
    const { el } = criar({ values: { carinho: 90 }, changes: [{ kind: 'quero', at }] });
    expect(el.querySelector('.frase')?.textContent?.replace(/\s+/g, ' ').trim()).toContain('Lucas tá querendo bem mais carinho hoje.');
    expect(el.querySelector('.quando')?.textContent).toContain('Lucas mudou hoje, ');
  });

  it('parte íntima salva hoje não põe "hoje" num pedido de outro dia', () => {
    const antes = new Date(Date.now() - 3 * 24 * 60 * 60 * 1000).toISOString();
    const changes = [{ kind: 'quero', at: antes }, { kind: 'intimo', at: new Date().toISOString() }];
    const { el } = criar({ values: { carinho: 90 }, changes, intimateOpen: true });
    expect(el.querySelector('.frase')?.textContent).not.toContain('hoje');
    expect(el.querySelector('.quando')?.textContent).toContain('mudou hoje, ');
  });

  it('sem hora, a linha "mudou" não aparece', () => {
    const { el } = criar({ values: { carinho: 90 } });
    expect(el.querySelector('.quando')).toBeNull();
  });

  it('parte íntima: fechada, abre e fecha pelo botão; volta fechada ao trocar de pessoa', () => {
    const { f, el } = criar({ values: { carinho: 60, sexo: 90 }, intimateOpen: true, personId: 'a' });
    const botao = () => el.querySelector<HTMLButtonElement>('button.intima')!;
    expect(botao().getAttribute('aria-expanded')).toBe('false');
    expect(botao().textContent).toContain('Só de vocês dois');
    expect(botao().querySelector('[aria-hidden="true"]')?.textContent).toBe('🔒');
    expect(el.textContent).not.toContain('Sexo');
    botao().click();
    f.detectChanges();
    expect(botao().getAttribute('aria-expanded')).toBe('true');
    expect(el.querySelector('#' + botao().getAttribute('aria-controls'))?.textContent).toContain('Sexo');
    botao().click();
    f.detectChanges();
    expect(el.textContent).not.toContain('Sexo');
    botao().click();
    f.detectChanges();
    f.componentRef.setInput('personId', 'b');
    f.detectChanges();
    expect(botao().getAttribute('aria-expanded')).toBe('false');
  });

  it('sem namoro confirmado não há botão da parte íntima', () => {
    const { el } = criar({ values: { carinho: 60, sexo: 90 }, intimateOpen: false });
    expect(el.querySelector('button')).toBeNull();
  });
});
