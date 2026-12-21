import { Injectable, signal } from '@angular/core';
import { Capacitor } from '@capacitor/core';
import { APP_CONFIG } from './config';

/** Onde baixar o APK mais novo. */
export const APK_URL = 'https://github.com/vinidotruan/moodometro/releases/latest/download/moodometro.apk';

/**
 * Documento público com a versão mínima do APK (versionCode do android/app/build.gradle), servido pelo próprio
 * Firebase Hosting do ambiente: public/versao-minima.json. Subir o número lá e publicar o site trava os APKs antigos.
 */
export const minVersionUrl = (projectId: string) => `https://${projectId}.web.app/versao-minima.json`;

/**
 * true só quando dá pra afirmar que o APK está velho. Sem rede, resposta estranha ou versão ilegível: deixa usar,
 * pra um erro do lado de cá nunca trancar todo mundo fora do app.
 */
export async function apkTooOld(build: string | number, url: string, fetchFn: typeof fetch = fetch): Promise<boolean> {
  if (!/^[1-9]\d*$/.test(String(build))) return false;
  const mine = Number(build);
  try {
    const r = await fetchFn(url, { cache: 'no-store' });
    if (!r.ok) return false;
    const min = Number((await r.json())?.android);
    return Number.isInteger(min) && mine < min;
  } catch {
    return false;
  }
}

/** No APK, confere ao abrir e ao voltar pro app se esta versão ainda pode ser usada. No site e no iPhone, nada. */
@Injectable({ providedIn: 'root' })
export class MinVersionService {
  readonly blocked = signal(false);
  readonly apkUrl = APK_URL;

  constructor() {
    const projectId = APP_CONFIG.firebase?.projectId;
    if (Capacitor.getPlatform() !== 'android' || !projectId) return;
    void import('@capacitor/app').then(async ({ App }) => {
      const check = async () => this.blocked.set(await apkTooOld((await App.getInfo()).build, minVersionUrl(projectId)));
      await App.addListener('resume', () => void check());
      await check();
    });
  }

  async download(): Promise<void> {
    const { Browser } = await import('@capacitor/browser');
    await Browser.open({ url: APK_URL });
  }
}
