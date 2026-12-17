import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.moodometro.app',
  appName: 'Moodômetro',
  webDir: 'dist/moodometro-ui/browser',
  server: {
    androidScheme: 'https',
  },
  ios: {
    // Em teste o Capacitor escreve no console tudo que o código nativo devolve, e aí passa o token do Spotify.
    loggingBehavior: 'none',
  },
};

export default config;
