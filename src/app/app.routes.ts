import { Routes } from '@angular/router';
import type { PessoaPage } from './pages/pessoa.page';
import { redirectIfSignedIn, requireAuth } from './core/auth/auth.guard';

export const routes: Routes = [
  {
    path: 'entrar',
    canActivate: [redirectIfSignedIn],
    title: 'Entrar · Moodômetro',
    loadComponent: () => import('./pages/login.page').then((m) => m.LoginPage),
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
