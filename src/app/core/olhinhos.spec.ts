import { describe, expect, it } from 'vitest';
import type { MuralPost } from './backend/types';
import { countVisit, passedLimit, PEEK_LIMIT, PeekCount, postTimes, showsEyes } from './olhinhos';

const post = (mine: boolean, createdAt: string | null): MuralPost => ({ id: createdAt ?? 'x', text: 'oi', mine, createdAt } as MuralPost);

describe('olhinhos', () => {
  it('passa do limite só na 11ª abertura sem recado novo', () => {
    let c: PeekCount | undefined;
    for (let i = 1; i <= PEEK_LIMIT; i++) {
      c = countVisit(c, 100).next;
      expect(passedLimit(c)).toBe(false);
    }
    c = countVisit(c, 100).next;
    expect(c.n).toBe(11);
    expect(passedLimit(c)).toBe(true);
  });

  it('recado novo da pessoa recomeça do 1 e avisa', () => {
    const { next, reset } = countVisit({ base: 100, n: 15 }, 200);
    expect(next).toEqual({ base: 200, n: 1 });
    expect(reset).toBe(true);
  });

  it('recado dela que sumiu (venceu ou foi apagado) não recomeça', () => {
    expect(countVisit({ base: 200, n: 5 }, 100)).toEqual({ next: { base: 200, n: 6 }, reset: false });
  });

  it('separa as horas dos meus recados e dos dela; o que ainda está indo conta como agora', () => {
    const posts = [post(true, '2026-12-26T10:00:00.000Z'), post(false, '2026-12-26T09:00:00.000Z'), post(true, null)];
    expect(postTimes(posts, true, 5)).toEqual([Date.parse('2026-12-26T10:00:00.000Z'), 5]);
    expect(postTimes(posts, false)).toEqual([Date.parse('2026-12-26T09:00:00.000Z')]);
  });

  it('mostra os olhinhos até eu postar depois do aviso', () => {
    expect(showsEyes(null, [])).toBe(false);
    expect(showsEyes(undefined, [])).toBe(false);
    expect(showsEyes(1000, [])).toBe(true);
    expect(showsEyes(1000, [500, 1000])).toBe(true);
    expect(showsEyes(1000, [500, 1001])).toBe(false);
  });
});
