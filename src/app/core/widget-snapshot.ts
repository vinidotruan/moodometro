import { DRAWING_INKS, DRAWING_WIDTHS, moodDef, MOODS, parseDrawing } from '../../lib/ui';
import { drawingExpired, intimateOpen, MuralPost, Person } from './backend/types';

/** Cores do tema do app, já em hexadecimal: o widget não conhece o CSS. `lado` é o fundo de quem está sem humor de hoje. */
export interface WidgetColors {
  fundo: string;
  lado: string;
  borda: string;
  texto: string;
  suave: string;
  humor: string;
  sobreHumor: string;
}

/**
 * Desenho em traços, num quadrado de 1000 por 1000. `c` é a cor, `e` a espessura e `p` os pontos em
 * sequência (x, y, x, y…). O papel é sempre claro, em qualquer tema.
 */
export interface WidgetDrawing {
  tracos: { c: string; e: number; p: number[] }[];
  em: string | null;
}

/**
 * O que pode aparecer com o celular bloqueado, além do humor. O assunto do humor nunca entra aqui.
 * O recado vem repetido, e só quando a pessoa ligou: desligado, nem chega ao arquivo por este caminho.
 */
export interface WidgetLock {
  recado: { texto: string; emoji: string | null; foto: boolean; em: string | null } | null;
  desenho: boolean;
  /** Só Android: aviso sem som com o humor de hoje, pra quem não tem widget na tela de bloqueio. */
  aviso: boolean;
}

/**
 * O retrato que os widgets do Android e do iPhone leem. Fica no aparelho, num arquivo do próprio app,
 * fora do backup. Nada de nome, foto, id, login ou parte íntima aqui dentro: quem lê o arquivo é o sistema,
 * e o que ele mostra fica à vista na tela inicial.
 *
 * - `sem_login`, `sem_par`: só as cores, nenhum dado de ninguém.
 * - `conferir`: a chave da outra pessoa mudou. Sai tudo até alguém conferir no app.
 * - `ok`: namoro confirmado pelos dois.
 */
export interface WidgetSnapshot {
  v: 1;
  estado: 'ok' | 'sem_login' | 'sem_par' | 'conferir';
  cores: WidgetColors;
  /** Quando o app viu isto pela última vez. Velho demais, o recado e o desenho saem da tela. */
  vistoEm: string;
  /** `cara` é o desenho em traço do humor, usado na tela de bloqueio. Humor criado pela pessoa não tem: vai o emoji. */
  humor?: { emoji: string; nome: string; cara: string | null } | null;
  humorEm?: string | null;
  assunto?: string | null;
  recado?: { texto: string; emoji: string | null; foto: boolean; desenho: boolean; meu: boolean; em: string | null } | null;
  /** A pessoa escolheu não mostrar o que o par escreveu (recado e assunto do humor) no widget. */
  recadoEscondido?: boolean;
  desenho?: WidgetDrawing | null;
  bloqueio?: WidgetLock;
  /** Onde o widget confere sozinho se tem novidade (Bell, em backend/types.ts): mudou a hora, ele mostra "Tem novidade". */
  sininho?: { url: string; visto: string | null } | null;
}

/** O widget mostra duas ou três linhas: guardar mais que isto seria só texto a mais no aparelho. */
export const WIDGET_TEXT_MAX = 140;
const cut = (s: string) => ([...s].length > WIDGET_TEXT_MAX ? [...s].slice(0, WIDGET_TEXT_MAX - 1).join('').trimEnd() + '…' : s);

export interface WidgetSource {
  signedIn: boolean;
  loading: boolean;
  failed: boolean;
  people: readonly Person[];
  murals: Readonly<Record<string, MuralPost[]>>;
  showNote: boolean;
  lock: { note: boolean; drawing: boolean; card: boolean };
}

/** Monta o retrato sem as cores e sem a hora. `null`: ainda não sei tudo, o widget fica como está. */
export function widgetContent(s: WidgetSource): Omit<WidgetSnapshot, 'cores' | 'vistoEm'> | null {
  if (!s.signedIn) return { v: 1, estado: 'sem_login' };
  if (s.loading) return null;
  const p = s.people.find((o) => !o.pending && intimateOpen(o));
  // Lista vazia por causa de erro não quer dizer que o namoro acabou.
  if (!p) return s.failed ? null : { v: 1, estado: 'sem_par' };
  if (!p.ready.status || !p.ready.mural || !p.ready.bell) return null;
  // Recado da amizade nunca sai do app, nem depois de virar namoro. Desenho vencido não volta pro aparelho: gravar sem ele apaga a cópia que o widget tinha.
  const posts = (s.murals[p.id] ?? []).filter((n) => !n.friend && (!n.drawing || !drawingExpired(n.createdAt)));
  const note = posts.at(0);
  const drawing = posts.find((n) => !n.mine && n.drawing);
  const lockNote = s.lock.note ? posts.find((n) => !n.mine && !n.drawing) : undefined;
  const strokes = parseDrawing(drawing?.drawing);
  const mood = p.mood ? moodDef(p.mood) : null;
  return {
    v: 1,
    estado: 'ok',
    humor: mood && { emoji: mood.emoji, nome: mood.label, cara: MOODS.some((m) => m.id === mood.id) ? mood.id : null },
    humorEm: mood && p.when,
    assunto: mood && p.topic && s.showNote ? cut(p.topic) : null,
    recado: note && s.showNote
      ? { texto: cut(note.text), emoji: note.emoji ?? null, foto: !!note.photo, desenho: !!note.drawing, meu: note.mine, em: note.createdAt }
      : null,
    recadoEscondido: !s.showNote,
    desenho: drawing && strokes
      ? { tracos: strokes.map((t) => ({ c: DRAWING_INKS[t.ink].color, e: DRAWING_WIDTHS[t.width].size, p: [...t.points] })), em: drawing.createdAt }
      : null,
    bloqueio: {
      recado: lockNote ? { texto: cut(lockNote.text), emoji: lockNote.emoji ?? null, foto: !!lockNote.photo, em: lockNote.createdAt } : null,
      desenho: s.lock.drawing,
      aviso: s.lock.card,
    },
    sininho: p.bell ? { url: p.bell.url, visto: p.bell.at } : null,
  };
}
