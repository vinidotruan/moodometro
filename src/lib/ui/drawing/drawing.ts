/**
 * Desenho em traços, num texto só: `1;10,500,330,480,230;42,425,375`.
 * O primeiro número é a versão. Cada traço começa com a tinta (0 a 5) e a espessura (0 a 2), e segue com
 * os pontos (x, y, x, y…) num quadrado de 1000 por 1000. Não é imagem: fica pequeno, cabe no mesmo lugar
 * da foto do recado e o widget consegue redesenhar numa cor só.
 */
export interface DrawingStroke {
  /** Tinta, pela posição em DRAWING_INKS. */
  ink: number;
  /** Espessura, pela posição em DRAWING_WIDTHS. */
  width: number;
  points: readonly number[];
}

/** Papel e tintas não mudam com o tema: quem manda e quem recebe veem o mesmo desenho. */
export const DRAWING_PAPER = '#FFFDF8';
export const DRAWING_INKS = [
  { name: 'Grafite', color: '#3D3A4E' },
  { name: 'Vermelho', color: '#D64545' },
  { name: 'Laranja', color: '#C27400' },
  { name: 'Verde', color: '#2E8B57' },
  { name: 'Azul', color: '#2F6FDB' },
  { name: 'Rosa', color: '#C2409A' },
] as const;
export const DRAWING_WIDTHS = [
  { name: 'fino', size: 12 },
  { name: 'médio', size: 26 },
  { name: 'grosso', size: 48 },
] as const;
export const DRAWING_SIDE = 1000;
/** O mesmo limite da foto do recado. */
export const DRAWING_MAX_CHARS = 32_000;
/** Distância mínima entre dois pontos: menos que isto o olho não vê, e o desenho só fica mais pesado. */
export const DRAWING_STEP = 10;

const FORMAT = /^1(?:;[0-5][0-2](?:,\d{1,4},\d{1,4})+)+$/;

export const encodeDrawing = (strokes: readonly DrawingStroke[]): string =>
  strokes.length ? ['1', ...strokes.map((s) => [`${s.ink}${s.width}`, ...s.points].join(','))].join(';') : '';

/** Os traços, ou null se não for um desenho: vem de outra pessoa, então nada fora do formato passa. */
export function parseDrawing(value: unknown): DrawingStroke[] | null {
  if (typeof value !== 'string' || value.length > DRAWING_MAX_CHARS || !FORMAT.test(value)) return null;
  const strokes = value.split(';').slice(1).map((part): DrawingStroke => {
    const [head, ...points] = part.split(',');
    return { ink: +head[0], width: +head[1], points: points.map(Number) };
  });
  return strokes.every((s) => s.points.every((n) => n <= DRAWING_SIDE)) ? strokes : null;
}

export const isDrawing = (value: unknown): value is string => parseDrawing(value) !== null;

/** Passa pelo meio de cada par de pontos: a linha sai redonda. Os widgets do Android e do iPhone fazem a mesma conta. */
export function strokePath(p: readonly number[]): string {
  let d = `M${p[0]} ${p[1]}`;
  let [x, y] = p;
  for (let i = 2; i + 1 < p.length; i += 2) {
    d += `Q${x} ${y} ${(x + p[i]) / 2} ${(y + p[i + 1]) / 2}`;
    [x, y] = [p[i], p[i + 1]];
  }
  // Um ponto só também aparece: a ponta redonda desenha a bolinha.
  return `${d}L${x} ${y + 0.01}`;
}
