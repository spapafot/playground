import { describe, expect, it } from 'vitest';

import { createUserPoolDetail } from '../../cognito-test-data';
import { createAppClientDetail } from '../applications-test-data';
import { platformsOf, toGuideValues } from './quick-setup-guide';

const POOL = createUserPoolDetail({ domain: 'orders' });

function codeOf(appClient: ReturnType<typeof createAppClientDetail>, platformId: string): string {
  const platform = platformsOf(appClient).find(({ id }) => id === platformId);
  if (!platform) throw new Error(`No platform ${platformId}`);
  const steps = platform.steps(toGuideValues(POOL, appClient));
  return steps.map((step) => step.code ?? '').join('\n');
}

describe('platformsOf', () => {
  it.each([
    ['a client with a secret', createAppClientDetail(), ['nodejs', 'python', 'java']],
    [
      'a public client',
      createAppClientDetail({ clientSecret: null }),
      ['react', 'angular', 'javascript', 'android', 'ios'],
    ],
    [
      'a machine-to-machine client',
      createAppClientDetail({ allowedOAuthFlows: ['client_credentials'] }),
      ['curl', 'nodejs', 'python'],
    ],
  ])('should offer the platforms of %s', (_case, appClient, ids) => {
    expect(platformsOf(appClient).map(({ id }) => id)).toEqual(ids);
  });
});

describe('the example code', () => {
  const web = createAppClientDetail({
    clientSecret: 'websecretvalue',
    callbackUrls: ['http://localhost:4000/signed-in'],
  });

  it.each(['nodejs', 'python', 'java'])(
    'should serve the return URL and not show the client secret (%s)',
    (platformId) => {
      const code = codeOf(web, platformId);

      expect(code).toContain('4000');
      expect(code).toContain('/signed-in');
      expect(code).toContain('/orders');
      expect(code).not.toContain('websecretvalue');
    },
  );

  it('should have placeholders for what the client and the pool do not have', () => {
    const appClient = createAppClientDetail({
      callbackUrls: [],
      logoutUrls: [],
      allowedOAuthScopes: [],
    });

    const values = toGuideValues(
      createUserPoolDetail({ domain: null, customDomain: null }),
      appClient,
    );

    expect(values).toMatchObject({
      domainUrl: '<domain URL>',
      returnUrl: '<return URL>',
      signOutUrl: '<allowed sign-out URL>',
      scopes: ['openid', 'email', 'phone'],
    });
    expect(platformsOf(appClient)[0]?.steps(values)[1]?.code).toContain("app.get('/callback'");
  });

  it('should escape a quote in a return URL', () => {
    const appClient = createAppClientDetail({
      clientSecret: null,
      callbackUrls: ["https://example.com/it's"],
    });

    expect(codeOf(appClient, 'react')).toContain("redirect_uri: 'https://example.com/it\\'s'");
  });

  it('should register the scheme of a mobile return URL', () => {
    const appClient = createAppClientDetail({
      clientSecret: null,
      callbackUrls: ['orders://callback'],
    });

    expect(codeOf(appClient, 'android')).toContain('appAuthRedirectScheme: "orders"');
  });

  it('should ask for a token by the host name with cURL', () => {
    const appClient = createAppClientDetail({
      allowedOAuthFlows: ['client_credentials'],
      allowedOAuthScopes: ['orders/read'],
    });

    const code = codeOf(appClient, 'curl');

    expect(code).toMatch(/'https:\/\/localhost:\d+\/orders\/oauth2\/token'/);
    expect(code).toContain('scope=orders/read');
  });
});
