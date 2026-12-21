import { announceErased, onErasedElsewhere } from './other-tab';

const tick = () => new Promise((r) => setTimeout(r, 50));

/** Outra aba: um canal de fora deste módulo, como o de outra página do mesmo site. */
function otherTab() {
  const ch = new BroadcastChannel('mm.banco-apagado');
  const heard: unknown[] = [];
  ch.onmessage = (e) => heard.push(e.data);
  return { say: (m: unknown) => ch.postMessage(m), heard, close: () => ch.close() };
}

describe('aviso entre abas: banco apagado', () => {
  it('a outra aba ouve que o banco foi apagado (e só uma vez por recado)', async () => {
    const other = otherTab();
    announceErased();
    await tick();
    expect(other.heard).toEqual(['apagado']);
    other.close();
  });

  it('esta aba ouve quando outra apaga', async () => {
    let heard = 0;
    const stop = onErasedElsewhere(() => heard++);
    const other = otherTab();
    other.say('apagado');
    await tick();
    expect(heard).toBe(1);
    stop();
    other.close();
  });

  it('não ouve o próprio recado: quem excluiu a conta não recarrega e vê "Conta excluída"', async () => {
    let heard = 0;
    const stop = onErasedElsewhere(() => heard++);
    announceErased();
    await tick();
    expect(heard).toBe(0);
    stop();
  });

  it('depois de parar de ouvir, não recarrega mais', async () => {
    let heard = 0;
    const stop = onErasedElsewhere(() => heard++);
    stop();
    const other = otherTab();
    other.say('apagado');
    await tick();
    expect(heard).toBe(0);
    other.close();
  });

  it('ignora outro recado no mesmo canal', async () => {
    let heard = 0;
    const stop = onErasedElsewhere(() => heard++);
    const other = otherTab();
    other.say('outra coisa');
    await tick();
    expect(heard).toBe(0);
    stop();
    other.close();
  });
});
