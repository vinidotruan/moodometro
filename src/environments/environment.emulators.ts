import type { AppConfig } from '../app/core/config';
import { DEMO_ACCOUNTS } from './environment.staging';

/** Emuladores neste computador (npm run emulators). Projeto "demo-" nunca fala com a nuvem. */
export const environment: AppConfig = {
  mode: 'firebase',
  firebase: { apiKey: 'demo', authDomain: 'localhost', projectId: 'demo-moodometro', appId: 'demo' },
  useEmulators: true,
  testLabel: 'Emulador',
  demoAccounts: DEMO_ACCOUNTS,
};
