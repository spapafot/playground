import { describe, expect, it } from 'vitest';

import { createUserPoolDetail } from '../../cognito-test-data';
import { createAppClientDetail } from '../applications-test-data';
import { platformsOf, toGuideValues } from './quick-setup-guide';

const POOL = createUserPoolDetail({ domain: 'orders' });
const CA_FILE = "C:/Ada's Files/emulator/9297/ca.pem";
const QUOTED_CA_FILE = "'C:/Ada'\\''s Files/emulator/9297/ca.pem'";

function codeOf(appClient: ReturnType<typeof createAppClientDetail>, platformId: string): string {
  const platform = platformsOf(appClient).find(({ id }) => id === platformId);
  if (!platform) throw new Error(`No platform ${platformId}`);
  const steps = platform.steps(toGuideValues(POOL, appClient, CA_FILE));
  return steps.map((step) => step.code ?? '').join('\n');
}

describe('platformsOf', () => {
  it.each([
    ['a client with a secret', createAppClientDetail(), ['nodejs', 'python', 'java']],
    [
      'a public client',
      createAppClientDetail({ hasClientSecret: false }),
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
    callbackUrls: ['http://localhost:4000/signed-in'],
  });

  it.each(['nodejs', 'python', 'java'])(
    'should serve the return URL and name the client secret without its value (%s)',
    (platformId) => {
      const code = codeOf(web, platformId);

      expect(code).toContain('4000');
      expect(code).toContain('/signed-in');
      expect(code).toContain('/orders');
      expect(code).toMatch(/<client secret>|CLIENT_SECRET/);
    },
  );

  /** The paths that the routes of the example answer. */
  function routesIn(code: string): (string | undefined)[] {
    return [...code.matchAll(/app\.(?:get|route)\(['"]([^'"]+)['"]/g)].map((match) => match[1]);
  }

  it.each([
    ['nodejs', 'http://localhost:3000', ['/', '/login', '/logout']],
    ['python', 'http://localhost:3000', ['/', '/login', '/logout']],
    ['nodejs', 'https://a.example.com/', ['/', '/login', '/logout']],
    ['python', 'http://localhost:3000/login', ['/', '/login', '/logout', '/start-sign-in']],
    ['nodejs', 'http://localhost:3000/login', ['/', '/login', '/logout', '/start-sign-in']],
    ['nodejs', 'http://localhost:3000/logout', ['/', '/login', '/logout', '/start-sign-out']],
    ['python', 'http://localhost:3000/done', ['/', '/done', '/login', '/logout']],
  ])('should serve each path once (%s, %s)', (platformId, returnUrl, paths) => {
    const code = codeOf(createAppClientDetail({ callbackUrls: [returnUrl] }), platformId);

    expect(routesIn(code).sort()).toEqual(paths);
  });

  it.each([
    ['nodejs', 'if (request.query.state) return completeSignIn(request, response, next);'],
    ['python', 'if "state" in request.args:\n        return callback()'],
  ])('should end the sign-in on a home page that is the return URL (%s)', (platformId, line) => {
    const home = createAppClientDetail({ callbackUrls: ['http://localhost:3000'] });

    expect(codeOf(home, platformId)).toContain(line);
    expect(codeOf(web, platformId)).not.toContain(line);
  });

  it('should ask for a return URL with a path of its own for Java', () => {
    const textOf = (returnUrl: string) => {
      const appClient = createAppClientDetail({ callbackUrls: [returnUrl] });
      const java = platformsOf(appClient).find(({ id }) => id === 'java');
      const steps = java?.steps(toGuideValues(POOL, appClient, CA_FILE));
      return steps?.find(({ title }) => title === 'Add the security configuration')?.text;
    };

    expect(textOf('http://localhost:3000')).toContain('a return URL with a path of its own');
    expect(textOf('http://localhost:3000/callback')).toBeUndefined();
  });

  it('should have placeholders for what the client and the pool do not have', () => {
    const appClient = createAppClientDetail({
      callbackUrls: [],
      logoutUrls: [],
      allowedOAuthScopes: [],
    });

    const values = toGuideValues(
      createUserPoolDetail({ domain: null, customDomain: null }),
      appClient,
      undefined,
    );

    expect(values).toMatchObject({
      domainUrl: '<domain URL>',
      returnUrl: '<return URL>',
      signOutUrl: '<allowed sign-out URL>',
      scopes: ['openid', 'email', 'phone'],
      caCertificatePath: "<path of the emulator's ca.pem>",
    });
    expect(platformsOf(appClient)[0]?.steps(values)[1]?.code).toContain("app.get('/callback'");
  });

  it('should escape a quote in a return URL', () => {
    const appClient = createAppClientDetail({
      hasClientSecret: false,
      callbackUrls: ["https://example.com/it's"],
    });

    expect(codeOf(appClient, 'react')).toContain("redirect_uri: 'https://example.com/it\\'s'");
  });

  it('should register the scheme of a mobile return URL', () => {
    const appClient = createAppClientDetail({
      hasClientSecret: false,
      callbackUrls: ['orders://callback'],
    });

    expect(codeOf(appClient, 'android')).toContain('appAuthRedirectScheme: "orders"');
  });

  it.each(['react', 'angular', 'javascript'])(
    'should take the used code out of the address, so a reload keeps the sign-in (%s)',
    (platformId) => {
      const appClient = createAppClientDetail({ hasClientSecret: false });

      expect(codeOf(appClient, platformId)).toContain(
        'window.history.replaceState({}, document.title,',
      );
    },
  );

  it.each([
    ['android', '.setNonce(null)'],
    ['ios', 'nonce: nil,'],
  ])('should not ask the emulator for a nonce that it leaves out (%s)', (platformId, line) => {
    const code = codeOf(createAppClientDetail({ hasClientSecret: false }), platformId);

    expect(code).toContain(
      `// The ID tokens of the emulator have no nonce. Leave this line out for AWS.\n    ${line}`,
    );
  });

  const machine = createAppClientDetail({ allowedOAuthFlows: ['client_credentials'] });
  it.each([
    ['the cURL request', machine, 'curl', '--cacert '],
    ['Node.js without users', machine, 'nodejs', 'NODE_EXTRA_CA_CERTS='],
    ['Python without users', machine, 'python', 'REQUESTS_CA_BUNDLE='],
    ['Node.js', web, 'nodejs', 'NODE_EXTRA_CA_CERTS='],
    ['Python', web, 'python', 'REQUESTS_CA_BUNDLE='],
    ['Java', web, 'java', '-file '],
  ])('should quote the path of the certificate for %s', (_case, appClient, platformId, option) => {
    expect(codeOf(appClient, platformId)).toContain(`${option}${QUOTED_CA_FILE}`);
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
