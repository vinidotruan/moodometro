/**
 * Configuração do app. Os valores ficam em src/environments/, um arquivo por ambiente:
 *   environment.ts            → alpha, com gente de verdade (é o padrão)
 *   environment.staging.ts    → staging, outro projeto do Firebase, só com contas demo
 *   environment.emulators.ts  → emuladores neste computador, com as mesmas contas demo
 * O angular.json troca o arquivo conforme a configuração do build.
 *
 * mode: 'demo'     → contas (usuário e senha) e dados só no navegador (localStorage). Sem rede.
 * mode: 'firebase' → login real com usuário e senha (Firebase Auth) + dados no Firestore.
 *
 * Para ligar o modo firebase:
 * 1. Console do Firebase → crie um projeto e um app Web; ponha o config em src/environments/environment.ts
 *    e a apiKey em src/environments/keys.alpha.json (fora do git; copie de keys.alpha.example.json).
 * 2. Authentication → Sign-in method → ative "E-mail/senha". O usuário vira um e-mail
 *    sintético (ruan@usuarios.moodometro.app), então o próprio Firebase garante que é único.
 * 3. Authentication → Settings → Authorized domains: o domínio onde o app roda.
 * 4. Firestore Database → criar (modo produção). Depois, no terminal:
 *      npx firebase login
 *      npx firebase use <id-do-projeto>
 *      npx firebase deploy --only firestore
 * 5. Troque mode para 'firebase'.
 *
 * useEmulators: true → aponta Auth e Firestore pros emuladores locais
 * (npm run emulators). Bom pra desenvolver sem mexer em dado real.
 */
import { environment } from '../../environments/environment';

/** Página pública que explica o que o app guarda e quem consegue ver. */
export const PRIVACY_URL = 'https://vinidotruan.github.io/moodometro/privacidade.html';

export interface FirebaseWebConfig {
  apiKey: string;
  authDomain: string;
  projectId: string;
  appId: string;
}

export interface AppConfig {
  mode: 'demo' | 'firebase';
  firebase: FirebaseWebConfig | null;
  useEmulators: boolean;
  /**
   * Client ID do app no painel do Spotify (developer.spotify.com). É público: o login usa PKCE, sem segredo,
   * e nenhum segredo do Spotify deve entrar aqui. Vazio: o botão "Escolher do meu Spotify" não aparece.
   * Os endereços de volta cadastrados lá são <site>/spotify e com.moodometro.app://spotify, sem barra no fim.
   */
  spotifyClientId?: string;
  /**
   * Mandar desenho pelo mural. Vai legível pro banco, como os recados e as fotos, até o mural ser cifrado de
   * ponta a ponta (decisão do Ruan em 17/12/2026).
   */
  drawing?: boolean;
  /** Endereço do site, com barra no fim. Entra nos convites criados dentro do app, onde o endereço da página é local. */
  siteUrl?: string;
  /** Nome do ambiente de teste. Aparece na tela, pra ninguém confundir com o app de verdade. */
  testLabel?: string;
  /** Contas demo com entrada em um toque. NUNCA no ambiente de verdade: a senha vai dentro do app. */
  demoAccounts?: readonly DemoAccount[];
}

export interface DemoAccount {
  username: string;
  name: string;
  password: string;
  /** Pra que serve essa conta no teste. */
  hint: string;
}

export const APP_CONFIG: AppConfig = environment;

/** Endereço de um documento do banco pra quem lê sem o SDK (o widget). */
export const documentUrl = (path: string) =>
  `${APP_CONFIG.useEmulators ? 'http://localhost:8080' : 'https://firestore.googleapis.com'}/v1/projects/${APP_CONFIG.firebase?.projectId}/databases/(default)/documents/${path}`;

export const isFirebaseMode = APP_CONFIG.mode === 'firebase' && APP_CONFIG.firebase !== null;
