import { bootstrapApplication } from '@angular/platform-browser';
import { appConfig } from './app/app.config';
import { App } from './app/app';
import { startEasterEgg } from './app/core/easter-egg';
import { hideSplash, hideSplashWhenReady } from './app/core/splash';

startEasterEgg();

bootstrapApplication(App, appConfig)
  .then((app) => hideSplashWhenReady(app.injector))
  .catch((err) => {
    console.error(err);
    // Sem app não tem o que esperar: tira a abertura pra não ficar presa.
    hideSplash();
  });
