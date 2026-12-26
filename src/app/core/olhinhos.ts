/**
 * Olhinhos: o par abriu o mural de vocês mais de `PEEK_LIMIT` vezes sem você postar. A contagem fica só no aparelho de
 * quem abre (`peekKey`); o banco recebe um aviso cifrado só quando passa do limite, e ele sai quando o outro posta.
 */
import type { MuralPost } from './backend/types';

/** Mais de 10 aberturas: os olhinhos aparecem na 11ª. */
export const PEEK_LIMIT = 10;

/** Contagem de uma pessoa. `base`: hora do recado mais novo dela que este aparelho viu quando contou. */
export interface PeekCount {
  base: number;
  n: number;
}

/** Hora dos recados, de quem escreveu (`mine`) ou da outra pessoa. Recado ainda indo pro servidor conta como agora. */
export function postTimes(posts: readonly MuralPost[], mine: boolean, now = Date.now()): number[] {
  return posts.filter((p) => p.mine === mine).map((p) => (p.createdAt ? Date.parse(p.createdAt) : now));
}

/**
 * Mais uma abertura do mural. `newest`: recado mais novo da pessoa que eu conheço agora (0: nenhum).
 * Se ela postou depois da contagem, recomeça do 1 e `reset` avisa pra apagar o meu aviso do banco.
 */
export function countVisit(prev: PeekCount | undefined, newest: number): { next: PeekCount; reset: boolean } {
  const reset = !!prev && newest > prev.base;
  const n = !prev || reset ? 1 : prev.n + 1;
  return { next: { base: Math.max(newest, prev?.base ?? 0), n }, reset };
}

export const passedLimit = (c: PeekCount) => c.n > PEEK_LIMIT;

/** Os olhinhos aparecem pra mim: o par passou do limite em `at` e eu não postei nada depois. */
export function showsEyes(at: number | null | undefined, myPosts: readonly number[]): boolean {
  return typeof at === 'number' && !myPosts.some((t) => t > at);
}
