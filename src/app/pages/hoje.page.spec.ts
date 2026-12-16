import { shareButtonText } from './hoje.page';

describe('texto do botão de compartilhar', () => {
  it('diz com quantas pessoas vai compartilhar', () => {
    expect(shareButtonText(2, false)).toBe('Compartilhar com 2 pessoas');
    expect(shareButtonText(1, false)).toBe('Compartilhar com 1 pessoa');
  });

  it('depois de compartilhar, fala em atualizar, com a quantidade', () => {
    expect(shareButtonText(3, true)).toBe('Atualizar para 3 pessoas');
    expect(shareButtonText(1, true)).toBe('Atualizar para 1 pessoa');
  });

  it('sem ninguém marcado, não promete que alguém vai ver', () => {
    expect(shareButtonText(0, false)).toBe('Compartilhar humor');
    expect(shareButtonText(0, true)).toBe('Atualizar humor');
  });
});
