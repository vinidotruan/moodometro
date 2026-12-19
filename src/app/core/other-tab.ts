/**
 * Recado entre abas do app no mesmo navegador: "apaguei a cópia offline do banco" (alguém saiu da conta).
 * Apagar o IndexedDB desliga o Firestore das outras abas, que ficariam no esqueleto para sempre, ainda achando
 * que tem alguém logado. Elas recarregam: a sessão também acabou, então caem no login com um banco novo.
 * No app do Android e do iPhone só existe uma tela, e o recado não tem quem ouça.
 */
const CHANNEL = 'mm.banco-apagado';

export function announceErased(): void {
  if (typeof BroadcastChannel === 'undefined') return;
  const channel = new BroadcastChannel(CHANNEL);
  channel.postMessage('apagado');
  channel.close();
}

/** Escuta o recado das outras abas (a própria aba não recebe o que manda). Devolve como parar de ouvir. */
export function onErasedElsewhere(then: () => void): () => void {
  if (typeof BroadcastChannel === 'undefined') return () => {};
  const channel = new BroadcastChannel(CHANNEL);
  channel.onmessage = (e) => {
    if (e.data === 'apagado') then();
  };
  return () => channel.close();
}
