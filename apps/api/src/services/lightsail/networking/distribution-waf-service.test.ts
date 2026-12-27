import {
  GetDistributionsCommand,
  LightsailClient,
  UpdateDistributionCommand,
  type WafRule,
} from '@aws-sdk/client-lightsail';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import { callRoute, createTestLightsailContext, withApiErrors } from '../lightsail-test-context.js';
import { createNetworkingRoutes } from './routes.js';

const WAF = '/distributions/lc-ls-net-cdn/waf';
const COMMON = 'AWSManagedRulesCommonRuleSet';
const LOGIN = 'AWSManagedRulesATPRuleSet';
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

  it('should turn off one rule group only', async () => {
    // Arrange
    mockStored([storedLogin, { name: COMMON }]);

    // Act
    const response = await callRoute(routes(), `${WAF}/rule-groups/${COMMON}`, 'DELETE');

    // Assert
    expect(response.status).toBe(204);
    expect(sentUpdates()[0]?.wafRules).toEqual([storedLogin]);
  });
});
