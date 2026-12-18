import { describe, expect, it } from 'vitest';
import { environment as production } from '../../environments/environment';
import { environment as staging } from '../../environments/environment.staging';
import { testRecoveryCode } from './config';

describe('código de recuperação fixo (só staging)', () => {
  it('produção não tem código fixo', () => {
    expect(production.testRecoveryCode).toBeUndefined();
    expect(testRecoveryCode(production)).toBeUndefined();
  });

  it('staging usa o código fixo de teste', () => {
    expect(testRecoveryCode(staging)).toBe(staging.testRecoveryCode);
    expect(staging.testRecoveryCode).toMatch(/^([0-9A-Z]{4}-){7}[0-9A-Z]{4}$/);
  });

  it('mesmo se alguém puser o código fixo na config de produção, ele não vale', () => {
    expect(testRecoveryCode({ ...production, testRecoveryCode: 'AAAA-AAAA-AAAA-AAAA-AAAA-AAAA-AAAA-AAAA' })).toBeUndefined();
  });

  it('sem Firebase também não vale', () => {
    expect(testRecoveryCode({ ...staging, firebase: null })).toBeUndefined();
  });
});
