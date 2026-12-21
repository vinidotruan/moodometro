/**
 * Recado entre abas do app no mesmo navegador: "apaguei a cópia offline do banco" (alguém saiu da conta).
 * Apagar o IndexedDB desliga o Firestore das outras abas, que ficariam no esqueleto para sempre, ainda achando
 * que tem alguém logado. Elas recarregam: a sessão também acabou, então caem no login com um banco novo.
 * No app do Android e do iPhone só existe uma tela, e o recado não tem quem ouça.
 *
 * Um canal só por aba, para falar e para ouvir: o navegador entrega o recado a todos os outros canais com o mesmo
 * nome, inclusive os da própria aba. Com dois canais a aba ouvia o próprio recado e recarregava, e quem acabou de
 * excluir a conta perdia a tela "Conta excluída".
 */
const CHANNEL = 'mm.banco-apagado';
let shared: BroadcastChannel | undefined;

function channel(): BroadcastChannel | undefined {
  if (typeof BroadcastChannel === 'undefined') return undefined;
  return (shared ??= new BroadcastChannel(CHANNEL));
}

export function announceErased(): void {
  channel()?.postMessage('apagado');
}

/** Escuta o recado das outras abas (a própria aba não recebe o que manda). Devolve como parar de ouvir. */
export function onErasedElsewhere(then: () => void): () => void {
  const c = channel();
  if (!c) return () => {};
  const listener = (e: MessageEvent) => {
    if (e.data === 'apagado') then();
  };
  c.addEventListener('message', listener);
  return () => c.removeEventListener('message', listener);
}
