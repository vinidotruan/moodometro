import type { AppConfig } from '../app/core/config';
import keys from './keys.alpha.json' with { type: 'json' };

/** Alpha: gente de verdade. */
export const environment: AppConfig = {
  mode: 'firebase',
  // A chave fica em keys.alpha.json, fora do git. Ela ainda vai dentro do app publicado:
  // quem protege os dados são as regras em firestore.rules.
  firebase: {
    apiKey: keys.apiKey,
    authDomain: 'moodometro-alpha.firebaseapp.com',
    projectId: 'moodometro-alpha',
    appId: '1:596181943122:web:823340947cf5675e85b08b',
  },
  useEmulators: false,
  siteUrl: 'https://moodometro-alpha.web.app/',
  drawing: true,
  // Vazio até o primeiro login real funcionar no staging: sem ele o botão do Spotify não aparece.
  spotifyClientId: '',
  // Parte pública da chave das denúncias (scripts/moderacao.mts). A privada fica só com o Ruan.
  moderationKey: 'pWwcNMTJm5b-g0gN-lkQJrrEdMqE8hAKD90OyEvFF1U',
};
