import type { AppConfig, DemoAccount } from '../app/core/config';
import keys from './keys.staging.json' with { type: 'json' };

/**
 * Contas demo do staging e dos emuladores, criadas por scripts/seed-demo.mts.
 * A senha fica em keys.staging.json, fora do git, mas vai dentro do app de staging:
 * quem abre o site entra. Nesses ambientes não existe dado real.
 */
const password = keys.demoPassword;

export const DEMO_ACCOUNTS: readonly DemoAccount[] = [
  { username: 'mari.demo', name: 'Mari', password, hint: 'a conta completa: namoro, amizades e um pedido' },
  { username: 'dany.demo', name: 'Dany', password, hint: 'namoro com Mari' },
  { username: 'ana.demo', name: 'Ana', password, hint: 'amizade com Mari' },
  { username: 'pedro.demo', name: 'Pedro', password, hint: 'amizade com Mari' },
  { username: 'caio.demo', name: 'Caio', password, hint: 'pediu pra se conectar com Mari' },
];

/** Staging: projeto separado do Firebase, só com contas demo. */
export const environment: AppConfig = {
  mode: 'firebase',
  firebase: {
    apiKey: keys.apiKey,
    authDomain: 'moodometro-staging.firebaseapp.com',
    projectId: 'moodometro-staging',
    appId: '1:217810152800:web:564f10c0213b085026c205',
  },
  useEmulators: false,
  siteUrl: 'https://moodometro-staging.web.app/',
  spotifyClientId: 'd3cdb78f878d426289554018f2b0a151',
  drawing: true,
  testLabel: 'Staging',
  demoAccounts: DEMO_ACCOUNTS,
};
