import { describe, expect, it } from 'vitest';

import { createUserPoolDetail } from '../cognito-test-data';
import { createAppClientDetail } from './applications-test-data';
import { emulatorDomainUrl, loginPageUrl, tokenIssuer } from './login-urls';

const POOL = createUserPoolDetail({
  id: 'us-east-1_abc',
  openIdConfigurationUrl: 'https://127.0.0.1:9297/us-east-1_abc/.well-known/openid-configuration',
  domain: 'orders',
});

describe('emulatorDomainUrl', () => {
  it('should put the domain below the address of the emulator', () => {
    expect(emulatorDomainUrl(POOL)).toBe('https://127.0.0.1:9297/orders');
  });

  it('should use a custom domain when the pool has no other one', () => {
    const pool = { ...POOL, domain: null, customDomain: 'auth.example.com' };

    expect(emulatorDomainUrl(pool)).toBe('https://127.0.0.1:9297/auth.example.com');
  });

  it('should return null for a pool without a domain', () => {
    expect(emulatorDomainUrl({ ...POOL, domain: null, customDomain: null })).toBeNull();
  });
});

describe('tokenIssuer', () => {
  it.each([
    ['ORIGINAL' as const, 'https://cognito-idp.us-east-1.amazonaws.com/us-east-1_abc'],
    ['UPDATED' as const, 'https://issuer-cognito-idp.us-east-1.amazonaws.com/us-east-1_abc'],
  ])('should name the issuer of a pool with the type %s', (issuerType, issuer) => {
    expect(tokenIssuer({ id: 'us-east-1_abc', issuerType })).toBe(issuer);
  });
});

describe('loginPageUrl', () => {
  it('should ask for the first return URL and every scope of the client', () => {
    const url = new URL(loginPageUrl(POOL, createAppClientDetail({ clientId: 'client' })) ?? '');

    expect(url.origin + url.pathname).toBe('https://127.0.0.1:9297/orders/login');
    expect(Object.fromEntries(url.searchParams)).toEqual({
      client_id: 'client',
      response_type: 'code',
      scope: 'email openid phone',
      redirect_uri: 'https://example.com/callback',
    });
  });

  it('should ask for tokens when the client has only the implicit flow', () => {
    const url = loginPageUrl(POOL, createAppClientDetail({ allowedOAuthFlows: ['implicit'] }));

    expect(url).toContain('response_type=token');
  });

  it.each([
    ['has no return URL', createAppClientDetail({ callbackUrls: [] })],
    ['has no OAuth flow', createAppClientDetail({ allowedOAuthFlows: [] })],
    ['signs in no users', createAppClientDetail({ allowedOAuthFlows: ['client_credentials'] })],
  ])('should return null when the client %s', (_case, appClient) => {
    expect(loginPageUrl(POOL, appClient)).toBeNull();
  });
});
