import { TestBed } from '@angular/core/testing';
import { firstEmoji, MuralComponent, MuralNote, MuralReaction } from './mural.component';

describe('mm-mural: reações', () => {
  const dela: MuralNote = { id: 'r1', text: 'Boa sorte hoje', mine: false, when: 'há 2 h' };
  const make = (notes: MuralNote[]) => {
    const f = TestBed.createComponent(MuralComponent);
    f.componentRef.setInput('notes', notes);
    f.componentRef.setInput('partnerName', 'Dany');
    const sent: MuralReaction[] = [];
    f.componentInstance.react.subscribe((r) => sent.push(r));
    f.detectChanges();
    const el = f.nativeElement as HTMLElement;
    const q = (s: string) => el.querySelector(s) as HTMLElement;
    return { f, el, q, sent };
  };
  afterEach(() => vi.useRealTimers());

  it('toque rápido é o "amei"; com reação, tira', () => {
    const { q, sent, f } = make([dela]);
    q('button.react').click();
    expect(sent).toEqual([{ id: 'r1', emoji: '💜' }]);
    f.componentRef.setInput('notes', [{ ...dela, reaction: '😂' }]);
    f.detectChanges();
    expect(q('button.react').textContent).toContain('Você reagiu');
    q('button.react').click();
    expect(sent[1]).toEqual({ id: 'r1', emoji: null });
  });

  it('tocar e segurar abre a fileira, e o toque que vem junto não reage', () => {
    vi.useFakeTimers();
    const { q, el, sent, f } = make([dela]);
    q('button.react').dispatchEvent(new Event('pointerdown'));
    vi.advanceTimersByTime(500);
    q('button.react').dispatchEvent(new Event('pointerup'));
    q('button.react').click();
    f.detectChanges();
    expect(sent).toEqual([]);
    const row = [...el.querySelectorAll('.picker button')].map((b) => b.textContent);
    expect(row).toEqual(['💜', '😂', '😮', '😢', '🔥', '👏', '🥺', '🙏']);
    (el.querySelectorAll('.picker button')[1] as HTMLElement).click();
    f.detectChanges();
    expect(sent).toEqual([{ id: 'r1', emoji: '😂' }]);
    expect(q('.picker')).toBeNull();
  });

  it('soltar antes do tempo é toque normal', () => {
    vi.useFakeTimers();
    const { q, sent, f } = make([dela]);
    q('button.react').dispatchEvent(new Event('pointerdown'));
    vi.advanceTimersByTime(200);
    q('button.react').dispatchEvent(new Event('pointerup'));
    vi.advanceTimersByTime(500);
    q('button.react').click();
    f.detectChanges();
    expect(sent).toEqual([{ id: 'r1', emoji: '💜' }]);
    expect(q('.picker')).toBeNull();
  });

  it('botão ao lado abre a fileira; a mesma reação tira, outra troca', () => {
    const { q, el, sent, f } = make([{ ...dela, reaction: '🔥' }]);
    q('.more-r').click();
    f.detectChanges();
    expect(q('.more-r').getAttribute('aria-expanded')).toBe('true');
    const fire = el.querySelector('.picker button[aria-pressed="true"]')!;
    expect(fire.getAttribute('aria-label')).toBe('Tirar a reação 🔥');
    (fire as HTMLElement).click();
    expect(sent).toEqual([{ id: 'r1', emoji: null }]);
  });

  it('"+": emoji do teclado vira reação; letra não', () => {
    const { q, sent, f } = make([dela]);
    q('.more-r').click();
    f.detectChanges();
    const input = q('.picker input') as HTMLInputElement;
    input.value = 'oi';
    input.dispatchEvent(new Event('input'));
    expect(sent).toEqual([]);
    input.value = '🦄';
    input.dispatchEvent(new Event('input'));
    expect(sent).toEqual([{ id: 'r1', emoji: '🦄' }]);
  });

  it('quem escreveu vê qual foi a reação', () => {
    const { el } = make([{ ...dela, mine: true, reaction: '👏' }]);
    expect(el.querySelector('.react.static')!.textContent).toContain('👏');
    expect(el.querySelector('.react.static')!.textContent).toContain('Dany reagiu');
  });

  it('primeiro emoji: junta família e bandeira, ignora texto', () => {
    expect(firstEmoji('👨‍👩‍👧 oi')).toBe('👨‍👩‍👧');
    expect(firstEmoji('🇧🇷')).toBe('🇧🇷');
    expect(firstEmoji('❤️')).toBe('❤️');
    expect(firstEmoji('a🔥')).toBeNull();
    expect(firstEmoji('1')).toBeNull();
    expect(firstEmoji('')).toBeNull();
  });
});
