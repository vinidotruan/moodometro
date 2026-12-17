import { isOffensive } from '../offense';

export interface AuthUser {
  uid: string;
  name: string;
  /** Nome de usuário: minúsculo, 3 a 20 caracteres (letras, números, ponto e _). */
  username: string;
}

/** Implementação concreta do login (demo ou Firebase). */
export interface AuthBackend {
  readonly kind: 'demo' | 'firebase';
  /** Restaura a sessão e avisa sempre que o usuário mudar. */
  init(onChange: (user: AuthUser | null) => void): Promise<void>;
  signIn(username: string, password: string): Promise<AuthUser>;
  signUp(username: string, name: string, password: string): Promise<AuthUser>;
  signOut(): Promise<void>;
  /** Confere a senha de quem está logado. O Firebase exige isso logo antes de excluir a conta. */
  confirmPassword(password: string): Promise<void>;
  /** Exclui o login em si. Os dados são apagados antes, pelo DataService. */
  deleteUser(): Promise<void>;
}

export type AuthErrorCode =
  | 'invalid-username'
  | 'missing-name'
  | 'offensive-name'
  | 'weak-password'
  | 'username-taken'
  | 'wrong-credentials'
  | 'too-many-requests'
  | 'offline'
  | 'not-configured'
  | 'unknown';

export class AuthError extends Error {
  constructor(
    message: string,
    readonly code: AuthErrorCode,
  ) {
    super(message);
  }
}

/** Normaliza ("@Ruan " → "ruan") e valida o nome de usuário. */
export function normalizeUsername(raw: string): string {
  const u = raw.trim().toLowerCase().replace(/^@/, '');
  if (!/^[a-z0-9._]{3,20}$/.test(u)) {
    throw new AuthError('O usuário precisa ter de 3 a 20 letras, números, ponto ou _.', 'invalid-username');
  }
  return u;
}

export function checkNewAccount(username: string, name: string, password: string): void {
  if (!name.trim()) throw new AuthError('Conta como você quer ser chamado.', 'missing-name');
  if (isOffensive(name) || isOffensive(username)) throw new AuthError('Esse nome parece ofensa. Escolhe outro?', 'offensive-name');
  if (password.length < 6) throw new AuthError('A senha precisa ter pelo menos 6 caracteres.', 'weak-password');
}

/** Marca no histórico da aba: a conta (uid) que acabou de ser criada na tela de cadastro, já tendo lido o aviso do convite. */
export const NEW_ACCOUNT = 'contaNova';
