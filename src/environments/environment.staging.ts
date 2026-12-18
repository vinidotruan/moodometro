import type { AppConfig, DemoAccount } from '../app/core/config';
import keys from './keys.staging.json' with { type: 'json' };

/**
 * Contas demo do staging e dos emuladores, criadas por scripts/seed-demo.mts.
 * A senha fica em keys.staging.json, fora do git, mas vai dentro do app de staging:
 * quem abre o site entra. Nesses ambientes não existe dado real.
 */
const password = keys.demoPassword;
/** Código de recuperação das contas demo. Não protege nada: aqui só tem dado inventado. */
const code = '7KMT-HBN1-25GC-C8DE-E65R-01Y2-MG4H-NN8B';

export const DEMO_ACCOUNTS: readonly DemoAccount[] = [
  { username: 'mari.demo', name: 'Mari', password, code, hint: 'a conta completa: namoro, amizades e um pedido' },
  { username: 'dany.demo', name: 'Dany', password, code, hint: 'namoro com Mari' },
  { username: 'ana.demo', name: 'Ana', password, code, hint: 'amizade com Mari' },
  { username: 'pedro.demo', name: 'Pedro', password, code, hint: 'amizade com Mari' },
  { username: 'caio.demo', name: 'Caio', password, code, hint: 'pediu pra se conectar com Mari' },
];

/**
 * Chave de moderação de mentira (a privada é só zeros): qualquer um abre as denúncias do staging e dos emuladores.
 * A de verdade o Ruan cria com scripts/moderacao.mts e só a parte pública entra em environment.ts.
 */
export const DEMO_MODERATION_KEY = '1UyGTah16X1n8e-pmjG39U0ZEkyiGOs5auZURO4hwE8';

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
  moderationKey: DEMO_MODERATION_KEY,
  siteUrl: 'https://moodometro-staging.web.app/',
  spotifyClientId: 'd3cdb78f878d426289554018f2b0a151',
  drawing: true,
  testLabel: 'Staging',
  demoAccounts: DEMO_ACCOUNTS,
  // Pedido do Ruan em 17/12: no staging ninguém precisa guardar nem digitar o código. Só dado inventado aqui.
  testRecoveryCode: code,
};
