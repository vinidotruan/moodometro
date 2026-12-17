import type { AppConfig } from '../app/core/config';
import { DEMO_ACCOUNTS } from './environment.staging';

/** Emuladores neste computador (npm run emulators). Projeto "demo-" nunca fala com a nuvem. */
export const environment: AppConfig = {
  mode: 'firebase',
  firebase: { apiKey: 'demo', authDomain: 'localhost', projectId: 'demo-moodometro', appId: 'demo' },
  useEmulators: true,
  spotifyClientId: 'd3cdb78f878d426289554018f2b0a151',
  drawing: true,
  testLabel: 'Emulador',
  demoAccounts: DEMO_ACCOUNTS,
};
