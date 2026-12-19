import { announceErased, onErasedElsewhere } from './other-tab';

const tick = () => new Promise((r) => setTimeout(r, 50));

describe('aviso entre abas: banco apagado', () => {
  it('a outra aba ouve que o banco foi apagado (e só uma vez por recado)', async () => {
    let heard = 0;
    const stop = onErasedElsewhere(() => heard++);
    announceErased();
    await tick();
    expect(heard).toBe(1);
    stop();
  });

  it('depois de parar de ouvir, não recarrega mais', async () => {
    let heard = 0;
    const stop = onErasedElsewhere(() => heard++);
    stop();
    announceErased();
    await tick();
    expect(heard).toBe(0);
  });

  it('ignora outro recado no mesmo canal', async () => {
    let heard = 0;
    const stop = onErasedElsewhere(() => heard++);
    const other = new BroadcastChannel('mm.banco-apagado');
    other.postMessage('outra coisa');
    other.close();
    await tick();
    expect(heard).toBe(0);
    stop();
  });
});
