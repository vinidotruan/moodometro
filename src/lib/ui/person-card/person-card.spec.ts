import { TestBed } from '@angular/core/testing';
import { PersonCardComponent } from './person-card.component';

describe('mm-person-card: quer sua atenção', () => {
  const make = (atencao: boolean) => {
    const f = TestBed.createComponent(PersonCardComponent);
    f.componentRef.setInput('name', 'Dany');
    f.componentRef.setInput('atencao', atencao);
    f.detectChanges();
    return { f, el: f.nativeElement as HTMLElement };
  };

  it('sem atenção: nada de olhinhos nem aviso', () => {
    const { el } = make(false);
    expect(el.querySelector('mm-olhinhos')).toBeNull();
    expect(el.textContent).not.toContain('quer sua atenção');
  });

  it('com atenção: olhinhos escondidos do leitor e aviso dentro do botão', () => {
    const { el } = make(true);
    expect(el.querySelector('mm-olhinhos svg')?.getAttribute('aria-hidden')).toBe('true');
    expect(el.querySelector('button .mm-sr-only')?.textContent).toBe('Dany quer sua atenção.');
  });
});
