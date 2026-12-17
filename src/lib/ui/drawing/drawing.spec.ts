import { TestBed } from '@angular/core/testing';
import { DrawingPadComponent } from './drawing-pad.component';
import { DRAWING_MAX_CHARS, encodeDrawing, isDrawing, parseDrawing, strokePath } from './drawing';

describe('formato do desenho', () => {
  it('ida e volta sem perder nada', () => {
    const strokes = [{ ink: 0, width: 1, points: [500, 330, 480, 230] }, { ink: 5, width: 2, points: [0, 1000] }];
    expect(encodeDrawing(strokes)).toBe('1;01,500,330,480,230;52,0,1000');
    expect(parseDrawing(encodeDrawing(strokes))).toEqual(strokes);
    expect(encodeDrawing([])).toBe('');
  });

  it('nada fora do formato passa: vem de outra pessoa', () => {
    for (const bad of ['', '1', '1;', '2;00,1,1', '1;60,1,1', '1;03,1,1', '1;00,1', '1;00,1,1,', '1;00,1001,1', '1;00,-1,1', '1;00,1,1\n', '<svg onload=x>', null, undefined, 7, {}]) {
      expect(isDrawing(bad), String(bad)).toBe(false);
    }
    expect(isDrawing('1;00' + ',10,10'.repeat(DRAWING_MAX_CHARS / 6))).toBe(false);
  });

  it('um toque só vira uma bolinha', () => {
    expect(strokePath([10, 20])).toBe('M10 20L10 20.01');
  });
});

describe('papel de desenhar', () => {
  const setup = () => {
    const fixture = TestBed.createComponent(DrawingPadComponent);
    const el = fixture.nativeElement as HTMLElement;
    const out: string[] = [];
    fixture.componentInstance.changed.subscribe((d) => out.push(d));
    fixture.detectChanges();
    const svg = el.querySelector('svg')!;
    svg.getBoundingClientRect = () => ({ left: 0, top: 0, width: 100, height: 100 }) as DOMRect;
    const fire = (type: string, x: number, y: number, pointerId = 1) => {
      svg.dispatchEvent(Object.assign(new Event(type), { pointerId, pointerType: 'touch', button: 0, clientX: x, clientY: y }));
      fixture.detectChanges();
    };
    const line = (...xy: [number, number][]) => {
      fire('pointerdown', ...xy[0]);
      xy.slice(1).forEach((p) => fire('pointermove', ...p));
      fire('pointerup', ...xy.at(-1)!);
    };
    const press = (text: string) => {
      const b = [...el.querySelectorAll<HTMLButtonElement>('button')].find((x) => (x.getAttribute('aria-label') ?? x.textContent)!.includes(text))!;
      b.click();
      fixture.detectChanges();
    };
    return { el, out, fire, line, press };
  };

  it('risca com a tinta e a espessura escolhidas, e o que sai da borda fica na borda', () => {
    const { out, line, press } = setup();
    line([10, 10], [20, 20]);
    press('Azul');
    press('Traço grosso');
    line([50, 50], [150, -20]);
    expect(out).toEqual(['1;01,100,100,200,200', '1;01,100,100,200,200;42,500,500,1000,0']);
    expect(isDrawing(out[1])).toBe(true);
  });

  it('desfazer tira um traço; depois de limpar, traz o desenho de volta', () => {
    const { out, line, press } = setup();
    line([10, 10]);
    line([20, 20]);
    press('Limpar');
    expect(out.at(-1)).toBe('');
    press('Desfazer');
    expect(out.at(-1)).toBe('1;01,100,100;01,200,200');
    press('Desfazer');
    expect(out.at(-1)).toBe('1;01,100,100');
  });

  it('a palma encostada não risca', () => {
    const { out, fire } = setup();
    fire('pointerdown', 10, 10, 1);
    fire('pointerdown', 90, 90, 2);
    fire('pointermove', 95, 95, 2);
    fire('pointerup', 95, 95, 2);
    expect(out).toEqual([]);
    fire('pointerup', 10, 10, 1);
    expect(out).toEqual(['1;01,100,100']);
  });

  it('papel cheio: o traço que não cabe fica de fora e o desenho continua', () => {
    const { el, out, line } = setup();
    const zigzag = Array.from({ length: 2200 }, (_, i): [number, number] => [i % 2 ? 90 : 10, i % 100]);
    line(...zigzag);
    expect(out).toHaveLength(1);
    line(...zigzag);
    line(...zigzag);
    expect(out.every(isDrawing)).toBe(true);
    expect(el.textContent).toContain('O papel encheu');
  });
});
