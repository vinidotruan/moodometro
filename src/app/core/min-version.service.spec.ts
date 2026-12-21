import { apkTooOld, minVersionUrl } from './min-version.service';

const answer = (body: unknown, ok = true) => vi.fn(async () => ({ ok, json: async () => body }) as Response);

describe('versão mínima do APK', () => {
  const url = minVersionUrl('moodometro-alpha');

  it('lê do site do próprio ambiente', () => {
    expect(url).toBe('https://moodometro-alpha.web.app/versao-minima.json');
  });

  it('trava só quem está abaixo da mínima', async () => {
    expect(await apkTooOld('13', url, answer({ android: 14 }))).toBe(true);
    expect(await apkTooOld('14', url, answer({ android: 14 }))).toBe(false);
    expect(await apkTooOld(15, url, answer({ android: 14 }))).toBe(false);
  });

  it('pede sempre a versão nova, sem cache', async () => {
    const f = answer({ android: 14 });
    await apkTooOld('14', url, f);
    expect(f).toHaveBeenCalledWith(url, { cache: 'no-store' });
  });

  it('na dúvida deixa usar: sem rede, erro, resposta estranha ou versão ilegível', async () => {
    const offline = vi.fn(async () => {
      throw new TypeError('Failed to fetch');
    });
    expect(await apkTooOld('13', url, offline)).toBe(false);
    expect(await apkTooOld('13', url, answer({ android: 14 }, false))).toBe(false);
    expect(await apkTooOld('13', url, answer({ android: 'x' }))).toBe(false);
    expect(await apkTooOld('13', url, answer(null))).toBe(false);
    expect(await apkTooOld('', url, answer({ android: 14 }))).toBe(false);
    expect(await apkTooOld('1.0', url, answer({ android: 14 }))).toBe(false);
  });
});
