import {
  GetDistributionsCommand,
  LightsailClient,
  UpdateDistributionBundleCommand,
  UpdateDistributionCommand,
  type WafRule,
} from '@aws-sdk/client-lightsail';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  callRoute,
  createTestLightsailContext,
  lightsailError,
  withApiErrors,
} from '../lightsail-test-context.js';
import { createNetworkingRoutes } from './routes.js';

const WAF = '/distributions/lc-ls-net-cdn/waf';
const COMMON = 'AWSManagedRulesCommonRuleSet';
const LOGIN = 'AWSManagedRulesATPRuleSet';
const PHP = 'AWSManagedRulesPHPRuleSet';
const lightsailMock = mockClient(LightsailClient);
const routes = () => withApiErrors(createNetworkingRoutes(createTestLightsailContext()));

const login = {
  loginPath: '/login',
  payloadType: 'JSON' as const,
  usernameField: '/user',
  passwordField: '/password',
};
const storedLogin: WafRule = { name: LOGIN, atpConfig: login };
const loadedLogin = {
  name: LOGIN,
  atpConfig: { ...login, responseInspection: null },
  acfpConfig: null,
  botControlConfig: null,
};

function mockStored(wafRules: WafRule[]): void {
  lightsailMock.on(GetDistributionsCommand).resolves({
    distributions: [{ name: 'lc-ls-net-cdn', waf: { isWafEnabled: true, wafRules } }],
  });
  lightsailMock.on(UpdateDistributionCommand).resolves({});
}

function sentUpdates() {
  return lightsailMock.commandCalls(UpdateDistributionCommand).map((call) => call.args[0].input);
}

beforeEach(() => {
  lightsailMock.reset();
});

describe('distribution WAF', () => {
  it('should enable WAF without a rule group', async () => {
    // Arrange
    mockStored([]);

    // Act
    const response = await callRoute(routes(), WAF, 'PUT', { isEnabled: true });

    // Assert
    expect(response.status).toBe(204);
    expect(sentUpdates()).toEqual([{ distributionName: 'lc-ls-net-cdn', enableWaf: true }]);
  });

  it('should turn on a rule group and keep the others', async () => {
    // Arrange
    mockStored([storedLogin]);

    // Act
    const response = await callRoute(routes(), `${WAF}/rule-groups/${COMMON}`, 'PUT', {});

    // Assert
    expect(response.status).toBe(204);
    expect(sentUpdates()[0]?.wafRules).toEqual([storedLogin, { name: COMMON }]);
  });

  it('should replace the settings of a rule group in its place', async () => {
    // Arrange
    mockStored([storedLogin, { name: COMMON }]);
    const responseInspection = { successCodes: [200], failureCodes: [401, 403] };

    // Act
    const response = await callRoute(routes(), `${WAF}/rule-groups/${LOGIN}`, 'PUT', {
      atpConfig: { ...login, responseInspection },
      loaded: loadedLogin,
    });

    // Assert
    expect(response.status).toBe(204);
    expect(sentUpdates()[0]?.wafRules).toEqual([
      { name: LOGIN, atpConfig: { ...login, responseInspection } },
      { name: COMMON },
    ]);
  });

  it.each([
    ['turned on', [storedLogin], null],
    ['turned off', [], loadedLogin],
    ['changed', [{ name: LOGIN, atpConfig: { ...login, loginPath: '/sign-in' } }], loadedLogin],
  ])('should refuse settings of a rule group that was %s elsewhere', async (_l, rules, loaded) => {
    // Arrange
    mockStored(rules);

    // Act
    const response = await callRoute(routes(), `${WAF}/rule-groups/${LOGIN}`, 'PUT', {
      atpConfig: login,
      loaded,
    });

    // Assert
    expect(response.status).toBe(409);
    expect(sentUpdates()).toHaveLength(0);
  });

  it.each([
    ['an unknown payload type', { payloadType: 'XML' }],
    ['success codes without failure codes', { responseInspection: { successCodes: [200] } }],
  ])('should refuse %s', async (_label, overrides) => {
    // Act
    const response = await callRoute(routes(), `${WAF}/rule-groups/${LOGIN}`, 'PUT', {
      atpConfig: { ...login, ...overrides },
    });

    // Assert
    expect(response.status).toBe(400);
  });

  it('should say in a plain sentence that WAF was disabled', async () => {
    // Arrange
    lightsailMock
      .on(GetDistributionsCommand)
      .resolves({ distributions: [{ name: 'lc-ls-net-cdn', waf: { isWafEnabled: false } }] });

    // Act
    const response = await callRoute(routes(), `${WAF}/rule-groups/${COMMON}`, 'PUT', {
      loaded: null,
    });

    // Assert
    expect(response.status).toBe(409);
    expect(response.body).toMatchObject({
      error: { message: expect.stringMatching(/^WAF is off for lc-ls-net-cdn\./) },
    });
    expect(sentUpdates()).toHaveLength(0);
  });

  it('should turn off one rule group only', async () => {
    // Arrange
    mockStored([storedLogin, { name: COMMON }]);

    // Act
    const response = await callRoute(routes(), `${WAF}/rule-groups/${COMMON}`, 'DELETE');

    // Assert
    expect(response.status).toBe(204);
    expect(sentUpdates()[0]?.wafRules).toEqual([storedLogin]);
  });

  it('should turn off several rule groups with one request', async () => {
    // Arrange
    mockStored([storedLogin, { name: COMMON }, { name: PHP }]);

    // Act
    const response = await callRoute(routes(), `${WAF}/rule-groups/turn-off`, 'POST', {
      ruleGroups: [LOGIN, PHP],
    });

    // Assert
    expect(response.status).toBe(204);
    expect(sentUpdates().map(({ wafRules }) => wafRules)).toEqual([[{ name: COMMON }]]);
  });
});

describe('change of the distribution plan', () => {
  const BUNDLE = '/distributions/lc-ls-net-cdn/bundle';
  const loaded = { isWafEnabled: true, ruleGroups: [COMMON, LOGIN] };

  function sentCommands() {
    return lightsailMock
      .calls()
      .map((call) => call.args[0])
      .filter((command) => !(command instanceof GetDistributionsCommand))
      .map(({ input }) => input);
  }

  it('should turn off what the new plan does not include after the plan', async () => {
    // Arrange
    mockStored([storedLogin, { name: COMMON }]);
    lightsailMock.on(UpdateDistributionBundleCommand).resolves({});

    // Act
    const medium = await callRoute(routes(), BUNDLE, 'PUT', {
      bundleId: 'medium_1_0',
      wafToTurnOff: [LOGIN],
      loaded,
    });
    const small = await callRoute(routes(), BUNDLE, 'PUT', {
      bundleId: 'small_1_0',
      wafToTurnOff: 'all',
      loaded,
    });

    // Assert
    expect([medium.status, small.status]).toEqual([204, 204]);
    expect(sentCommands()).toEqual([
      { distributionName: 'lc-ls-net-cdn', bundleId: 'medium_1_0' },
      { distributionName: 'lc-ls-net-cdn', wafRules: [{ name: COMMON }] },
      { distributionName: 'lc-ls-net-cdn', bundleId: 'small_1_0' },
      { distributionName: 'lc-ls-net-cdn', enableWaf: false },
    ]);
  });

  it('should keep the plan when a rule group was turned on elsewhere', async () => {
    // Arrange
    mockStored([storedLogin, { name: COMMON }, { name: PHP }]);

    // Act
    const response = await callRoute(routes(), BUNDLE, 'PUT', {
      bundleId: 'medium_1_0',
      wafToTurnOff: [LOGIN],
      loaded,
    });

    // Assert
    expect(response.status).toBe(409);
    expect(sentCommands()).toEqual([]);
  });

  it.each([
    ['WAF on with the smallest plan', { bundleId: 'small_1_0' }, 'WAF is on for lc-ls-net-cdn'],
    [
      'a rule group on that the plan does not include',
      { bundleId: 'medium_1_0', wafToTurnOff: [PHP] },
      `does not include these WAF rule groups of lc-ls-net-cdn: ${LOGIN}.`,
    ],
  ])('should refuse a plan that would leave %s', async (_case, body, message) => {
    // Arrange
    mockStored([storedLogin, { name: COMMON }, { name: PHP }]);

    // Act
    const response = await callRoute(routes(), BUNDLE, 'PUT', body);

    // Assert
    expect(response.status).toBe(409);
    expect(response.body).toMatchObject({ error: { message: expect.stringContaining(message) } });
    expect(sentCommands()).toEqual([]);
  });

  it('should leave WAF alone when the plan is refused, and say when only WAF failed', async () => {
    // Arrange
    mockStored([storedLogin]);
    const body = { bundleId: 'small_1_0', wafToTurnOff: 'all' };
    lightsailMock
      .on(UpdateDistributionBundleCommand)
      .rejectsOnce(lightsailError('OperationFailureException', 'Already updated this month.'))
      .resolves({});
    lightsailMock
      .on(UpdateDistributionCommand)
      .rejects(lightsailError('ServiceException', 'Try again.'));

    // Act
    const refused = await callRoute(routes(), BUNDLE, 'PUT', body);
    const updatesAfterRefusal = sentUpdates();
    const halfDone = await callRoute(routes(), BUNDLE, 'PUT', body);

    // Assert
    expect(refused.status).toBe(409);
    expect(updatesAfterRefusal).toEqual([]);
    expect(halfDone.body).toMatchObject({
      error: {
        message: expect.stringMatching(/^The plan of lc-ls-net-cdn was changed.*Try again/),
      },
    });
  });
});
