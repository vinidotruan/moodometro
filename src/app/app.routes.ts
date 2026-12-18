import { Routes, UrlSegment } from '@angular/router';
import type { DesenhoPage } from './pages/desenho.page';
import type { PessoaPage } from './pages/pessoa.page';
import { APP_CONFIG } from './core/config';
import { redirectIfSignedIn, requireAuth, requireLogin } from './core/auth/auth.guard';

export const routes: Routes = [
  {
    path: 'entrar',
    canActivate: [redirectIfSignedIn],
    title: 'Entrar · Moodômetro',
    loadComponent: () => import('./pages/login.page').then((m) => m.LoginPage),
  },
  {
    // Só pede login: é aqui que quem ainda não tem a chave neste aparelho resolve isso.
    path: 'chave',
    canActivate: [requireLogin],
    title: 'Sua chave · Moodômetro',
    loadComponent: () => import('./pages/chave.page').then((m) => m.ChavePage),
  },
  {
    path: 'convite/:code',
    canActivate: [requireAuth],
    title: 'Convite · Moodômetro',
    loadComponent: () => import('./pages/convite.page').then((m) => m.ConvitePage),
  },
  {
    // Sem login de propósito: é o link público de exclusão de conta que a Play Store pede.
    path: 'excluir-conta',
    title: 'Excluir conta · Moodômetro',
    loadComponent: () => import('./pages/excluir-conta.page').then((m) => m.ExcluirContaPage),
  },
  {
    // Modo janela: fora do shell, sem barra de abas. É o que o ícone da tela inicial abre.
    path: 'janela',
    canActivate: [requireAuth],
    title: 'Janela · Moodômetro',
    loadComponent: () => import('./pages/janela.page').then((m) => m.JanelaPage),
  },
  {
    // Papel na tela toda, fora do shell: a barra de abas ficaria debaixo do dedo.
    // Sem id (toque no widget do desenho), vale o par.
    matcher: (parts) => {
      if (parts[0]?.path !== 'desenho' || parts.length > 2) return null;
      const posParams: Record<string, UrlSegment> = parts[1] ? { id: parts[1] } : {};
      return { consumed: parts, posParams };
    },
    canMatch: [() => !!APP_CONFIG.drawing],
    canActivate: [requireAuth],
    canDeactivate: [(page: DesenhoPage) => page.canLeave()],
    title: 'Desenho · Moodômetro',
    loadComponent: () => import('./pages/desenho.page').then((m) => m.DesenhoPage),
  },
  {
    path: '',
    canActivate: [requireAuth],
    loadComponent: () => import('./pages/shell.page').then((m) => m.ShellPage),
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'hoje' },
      { path: 'hoje', title: 'Hoje · Moodômetro', loadComponent: () => import('./pages/hoje.page').then((m) => m.HojePage) },
      { path: 'pessoas', title: 'Pessoas · Moodômetro', loadComponent: () => import('./pages/pessoas.page').then((m) => m.PessoasPage) },
      { path: 'pessoas/:id', title: 'Pessoa · Moodômetro', canDeactivate: [(page: PessoaPage) => page.canLeave()], loadComponent: () => import('./pages/pessoa.page').then((m) => m.PessoaPage) },
      { path: 'convidar', title: 'Adicionar · Moodômetro', loadComponent: () => import('./pages/convidar.page').then((m) => m.ConvidarPage) },
      { path: 'perfil', title: 'Perfil · Moodômetro', loadComponent: () => import('./pages/perfil.page').then((m) => m.PerfilPage) },
    ],
  },
  { path: '**', redirectTo: 'hoje' },
];
