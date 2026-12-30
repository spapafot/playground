import {
  GetWebACLCommand,
  ListTagsForResourceCommand,
  type Rule,
  UpdateWebACLCommand,
  WAFV2Client,
  type WebACL,
} from '@aws-sdk/client-wafv2';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import { createTestRoutes, wafError } from '../test-routes.js';

const wafMock = mockClient(WAFV2Client);
const send = createTestRoutes();
const PATH = '/web-acls/regional/shop/1';

const visibility = (metricName: string) => ({
  SampledRequestsEnabled: true,
  CloudWatchMetricsEnabled: true,
  MetricName: metricName,
});

function countryRule(name: string, priority: number, countryCode = 'US'): Rule {
  return {
    Name: name,
    Priority: priority,
    Statement: { GeoMatchStatement: { CountryCodes: [countryCode as 'US'] } },
    Action: { Block: {} },
    VisibilityConfig: visibility(name),
  };
}

const SEARCH_RULE: Rule = {
  Name: 'search',
  Priority: 5,
  Statement: {
    ByteMatchStatement: {
      SearchString: new Uint8Array(Buffer.from('bad')),
      FieldToMatch: { UriPath: {} },
      TextTransformations: [{ Priority: 3, Type: 'NONE' }],
      PositionalConstraint: 'CONTAINS',
    },
  },
  Action: { Count: {} },
  VisibilityConfig: visibility('search'),
};

/** Every setting that UpdateWebACL takes, and one that this version of the SDK doesn't know. */
const SETTINGS = {
  Name: 'shop',
  Id: '1',
  DefaultAction: { Block: { CustomResponse: { ResponseCode: 418, CustomResponseBodyKey: 'tea' } } },
  Description: 'The shop',
  Rules: [countryRule('first', 0), SEARCH_RULE, countryRule('last', 9)],
  VisibilityConfig: visibility('shop'),
  DataProtectionConfig: {
    DataProtections: [
      { Field: { FieldType: 'SINGLE_HEADER', FieldKeys: ['authorization'] }, Action: 'HASH' },
    ],
  },
  CustomResponseBodies: { tea: { ContentType: 'TEXT_PLAIN', Content: 'short and stout' } },
  CaptchaConfig: { ImmunityTimeProperty: { ImmunityTime: 400 } },
  ChallengeConfig: { ImmunityTimeProperty: { ImmunityTime: 500 } },
  TokenDomains: ['example.com'],
  AssociationConfig: {
    RequestBody: { API_GATEWAY: { DefaultSizeInspectionLimit: 'KB_32' } },
  },
  OnSourceDDoSProtectionConfig: { ALBLowReputationMode: 'ACTIVE_UNDER_DDOS' },
  ApplicationConfig: { Attributes: [{ Name: 'type', Values: ['shop'] }] },
  FutureSetting: { On: true },
} as unknown as WebACL;

const READ_ONLY = {
  ARN: 'arn:aws:wafv2:us-east-1:000000000000:regional/webacl/shop/1',
  Capacity: 7,
  LabelNamespace: 'awswaf:000000000000:webacl:shop:',
  ManagedByFirewallManager: false,
  RetrofittedByFirewallManager: false,
};

function storeWebAcl(changes: Partial<WebACL> = {}, lockToken = 'token-1'): void {
  wafMock
    .on(GetWebACLCommand)
    .resolves({ WebACL: { ...SETTINGS, ...READ_ONLY, ...changes }, LockToken: lockToken });
}

const sentUpdates = () =>
  wafMock.commandCalls(UpdateWebACLCommand).map((call) => call.args[0].input);

/** The rule as the page got it. */
async function loadRule(name: string): Promise<Record<string, unknown>> {
  const { body } = await send('GET', PATH);
  return body.webAcl.document.Rules.find((rule: { Name: string }) => rule.Name === name);
}

beforeEach(() => {
  wafMock.reset();
  wafMock.on(UpdateWebACLCommand).resolves({ NextLockToken: 'next' });
  wafMock.on(ListTagsForResourceCommand).resolves({});
  storeWebAcl();
});

describe('saves of a web ACL', () => {
  const expectedInput = (changes: object) => ({
    ...SETTINGS,
    Scope: 'REGIONAL',
    LockToken: 'token-1',
    ...changes,
  });

  it.each([
    {
      change: 'the description',
      settings: { description: 'New' },
      loaded: { description: 'The shop' },
      expected: { Description: 'New' },
    },
    {
      change: 'the sampled requests of one rule',
      settings: { ruleVisibility: { last: { sampledRequests: false } } },
      loaded: { ruleVisibility: { last: { sampledRequests: true } } },
      expected: {
        Rules: [
          countryRule('first', 0),
          SEARCH_RULE,
          {
            ...countryRule('last', 9),
            VisibilityConfig: { ...visibility('last'), SampledRequestsEnabled: false },
          },
        ],
      },
    },
    {
      change: 'no description any more',
      settings: { description: null },
      loaded: { description: 'The shop' },
      expected: { Description: undefined },
    },
    {
      change: 'the CAPTCHA immunity time',
      settings: { captchaImmunityTime: 600 },
      loaded: { captchaImmunityTime: 400 },
      expected: { CaptchaConfig: { ImmunityTimeProperty: { ImmunityTime: 600 } } },
    },
    {
      change: 'no challenge immunity time any more',
      settings: { challengeImmunityTime: null },
      loaded: { challengeImmunityTime: 500 },
      expected: { ChallengeConfig: undefined },
    },
    {
      change: 'one more token domain',
      settings: { tokenDomains: ['example.com', 'example.org'] },
      loaded: { tokenDomains: ['example.com'] },
      expected: { TokenDomains: ['example.com', 'example.org'] },
    },
    {
      change: 'the body size limit of another resource type',
      settings: { bodySizeLimits: { COGNITO_USER_POOL: 'KB_64' } },
      loaded: { bodySizeLimits: { COGNITO_USER_POOL: null } },
      expected: {
        AssociationConfig: {
          RequestBody: {
            API_GATEWAY: { DefaultSizeInspectionLimit: 'KB_32' },
            COGNITO_USER_POOL: { DefaultSizeInspectionLimit: 'KB_64' },
          },
        },
      },
    },
    {
      change: 'sampled requests off',
      settings: { sampledRequests: false },
      loaded: { sampledRequests: true },
      expected: { VisibilityConfig: { ...visibility('shop'), SampledRequestsEnabled: false } },
    },
  ])('should send $change and everything else as it was', async (testCase) => {
    const { settings, loaded, expected } = testCase;

    const { status } = await send('PATCH', PATH, { settings, loaded });

    expect(status).toBe(204);
    expect(sentUpdates()).toEqual([expectedInput(expected)]);
  });

  it('should keep every setting when a rule changes', async () => {
    // Arrange
    const loaded = await loadRule('search');
    const rule = { ...loaded, Action: { Block: {} } };

    // Act
    const { status } = await send('PUT', `${PATH}/rules`, { rule, loaded });

    // Assert
    const [first, , last] = SETTINGS.Rules ?? [];
    const changedRule = { ...SEARCH_RULE, Action: { Block: {} } };
    expect(status).toBe(204);
    expect(sentUpdates()).toEqual([expectedInput({ Rules: [first, changedRule, last] })]);
  });

  it('should keep what somebody else changed since the page was opened', async () => {
    // Arrange
    const loaded = await loadRule('first');
    const otherRules = [countryRule('first', 2), countryRule('added', 3)];
    storeWebAcl({ Description: 'By somebody else', Rules: otherRules }, 'token-2');

    // Act
    const rule = { ...loaded, Action: { Count: {} } };
    const { status } = await send('PUT', `${PATH}/rules`, { rule, loaded });

    // Assert
    expect(status).toBe(204);
    expect(sentUpdates()).toEqual([
      expectedInput({
        LockToken: 'token-2',
        Description: 'By somebody else',
        Rules: [{ ...countryRule('first', 2), Action: { Count: {} } }, countryRule('added', 3)],
      }),
    ]);
  });

  it('should read again and apply the change once more after a stale lock token', async () => {
    // Arrange
    const newer = { ...SETTINGS, ...READ_ONLY, TokenDomains: ['example.net'] };
    wafMock
      .on(GetWebACLCommand)
      .resolvesOnce({ WebACL: { ...SETTINGS, ...READ_ONLY }, LockToken: 'token-1' })
      .resolves({ WebACL: newer, LockToken: 'token-2' });
    wafMock
      .on(UpdateWebACLCommand)
      .rejectsOnce(wafError('WAFOptimisticLockException'))
      .resolves({});

    // Act
    const { status } = await send('PATCH', PATH, {
      settings: { description: 'New' },
      loaded: { description: 'The shop' },
    });

    // Assert
    expect(status).toBe(204);
    expect(sentUpdates()[1]).toEqual(
      expectedInput({
        LockToken: 'token-2',
        Description: 'New',
        TokenDomains: ['example.net'],
      }),
    );
  });

  it('should say that the web ACL changed when the lock token is stale every time', async () => {
    wafMock.on(UpdateWebACLCommand).rejects(wafError('WAFOptimisticLockException'));

    const { status, body } = await send('PATCH', PATH, {
      settings: { description: 'New' },
      loaded: { description: 'The shop' },
    });

    expect(status).toBe(409);
    expect(body.error.code).toBe('ChangedSinceOpened');
  });

  it.each([
    ['the description', { description: 'New' }, { description: 'Old' }],
    ['the default action', { defaultAction: { Allow: {} } }, { defaultAction: { Block: {} } }],
    [
      'a body size limit',
      { bodySizeLimits: { API_GATEWAY: 'KB_64' } },
      { bodySizeLimits: { API_GATEWAY: 'KB_16' } },
    ],
  ])('should refuse to replace %s that somebody else changed', async (_what, settings, loaded) => {
    const { status, body } = await send('PATCH', PATH, { settings, loaded });

    expect(status).toBe(409);
    expect(body.error.code).toBe('ChangedSinceOpened');
    expect(sentUpdates()).toEqual([]);
  });

  it('should keep a token domain that somebody else added', async () => {
    storeWebAcl({ TokenDomains: ['example.com', 'other.test'] });

    await send('PATCH', PATH, {
      settings: { tokenDomains: ['mine.test'] },
      loaded: { tokenDomains: ['example.com'] },
    });

    expect(sentUpdates()[0]?.TokenDomains).toEqual(['other.test', 'mine.test']);
  });

  it('should send nothing when nothing changed', async () => {
    const { status } = await send('PATCH', PATH, {
      settings: { description: 'The shop' },
      loaded: { description: 'The shop' },
    });

    expect(status).toBe(204);
    expect(sentUpdates()).toEqual([]);
  });

  it.each([
    ['changed', { Rules: [countryRule('first', 0, 'CA')] }, 'Rule first changed since'],
    ['deleted', { Rules: [] }, 'Rule first was removed since'],
  ])('should refuse to save a rule that somebody else %s', async (_what, changes, message) => {
    // Arrange
    const loaded = await loadRule('first');
    storeWebAcl(changes);

    // Act
    const rule = { ...loaded, Action: { Count: {} } };
    const { status, body } = await send('PUT', `${PATH}/rules`, { rule, loaded });

    // Assert
    expect(status).toBe(409);
    expect(body.error.message).toContain(message);
    expect(sentUpdates()).toEqual([]);
  });
});

describe('the default action', () => {
  it('should tell plain Allow from plain Block when somebody else switched it', async () => {
    storeWebAcl({ DefaultAction: { Block: { CustomResponse: { ResponseCode: 403 } } } });

    const { status } = await send('PATCH', PATH, {
      settings: { defaultAction: { Block: {} } },
      loaded: { defaultAction: { Allow: {} } },
    });

    expect(status).toBe(409);
  });

  it('should refuse an action that is neither', async () => {
    const { status } = await send('PATCH', PATH, {
      settings: { defaultAction: { Count: {} } },
      loaded: { defaultAction: { Allow: {} } },
    });

    expect(status).toBe(400);
  });
});
