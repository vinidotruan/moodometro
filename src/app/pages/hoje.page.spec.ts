import { missedText, oldAppNote, shareButtonText, sharedText } from './hoje.page';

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

describe('aviso de pra quem o humor não foi', () => {
  it('versão antiga: diz quantas, o que fazer e quando vai', () => {
    expect(missedText(['Alguém', 'Alguém'], 2, [])).toBe(
      'Ainda não foi pra 2 pessoas com a versão antiga do app.',
    );
    expect(missedText(['Alguém'], 1, [])).toBe('Ainda não foi pra 1 pessoa com a versão antiga do app.');
  });

  it('chavinha nova: diz o nome e onde conferir', () => {
    expect(missedText(['Ana'], 0, ['Ana'])).toBe('Não foi pra Ana, que está com uma chavinha nova.');
    expect(missedText(['Ana', 'Bia', 'Cris'], 0, ['Ana', 'Bia', 'Cris'])).toContain('Não foi pra Ana, Bia e Cris, que estão');
  });

  it('os dois juntos', () => {
    const t = missedText(['Alguém', 'Ana'], 1, ['Ana']);
    expect(t).toContain('versão antiga');
    expect(t).toContain('Ana, que está com uma chavinha nova');
  });

  it('se a conta não fecha, cai no texto geral', () => {
    expect(missedText(['Ana', 'Bia'], 0, ['Ana'])).toBe('Ainda não foi pra Ana e Bia.');
  });

  it('aviso em "Quem vê" no singular e no plural', () => {
    expect(oldAppNote(1)).toBe('1 pessoa ainda usa a versão antiga do app.');
    expect(oldAppNote(2)).toBe('2 pessoas ainda usam a versão antiga do app.');
  });
});

describe('linha "Compartilhado às…"', () => {
  it('sem ninguém esperando, igual a antes', () => {
    expect(sharedText('10:36', 2, 0)).toBe('Compartilhado às 10:36 com 2 pessoas');
    expect(sharedText('10:36', 0, 0)).toBe('Compartilhado às 10:36');
  });

  it('não diz que chegou pra quem não chegou', () => {
    expect(sharedText('10:36', 0, 2)).toBe('Postado às 10:36. Ainda não chegou pra ninguém');
    expect(sharedText('10:36', 1, 1)).toBe('Compartilhado às 10:36 com 1 pessoa. Falta 1 pessoa');
    expect(sharedText('10:36', 3, 2)).toBe('Compartilhado às 10:36 com 3 pessoas. Falta 2 pessoas');
  });
});
