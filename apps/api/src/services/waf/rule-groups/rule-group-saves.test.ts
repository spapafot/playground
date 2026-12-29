import {
  CreateRuleGroupCommand,
  DeleteIPSetCommand,
  CreateIPSetCommand,
  GetRuleGroupCommand,
  ListRuleGroupsCommand,
  type RuleGroup,
  UpdateRuleGroupCommand,
  WAFV2Client,
} from '@aws-sdk/client-wafv2';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import { createTestRoutes, wafError } from '../test-routes.js';

const wafMock = mockClient(WAFV2Client);
const send = createTestRoutes();
const PATH = '/rule-groups/regional/common/1';

const visibility = {
  SampledRequestsEnabled: true,
  CloudWatchMetricsEnabled: false,
  MetricName: 'common',
};
const rule = {
  Name: 'us',
  Priority: 0,
  Statement: { GeoMatchStatement: { CountryCodes: ['US'] } },
  Action: { Block: {} },
  VisibilityConfig: visibility,
};
const newRule = { ...rule, Name: 'new', Priority: undefined };

/** What UpdateRuleGroup takes, with a setting that this version of the SDK doesn't know. */
const SETTINGS = {
  Name: 'common',
  Id: '1',
  Description: 'Used everywhere',
  Rules: [rule],
  VisibilityConfig: visibility,
  CustomResponseBodies: { tea: { ContentType: 'TEXT_PLAIN', Content: 'tea' } },
  FutureSetting: { On: true },
};

function storeRuleGroup(changes: object = {}, lockToken = 'token-1'): void {
  const ruleGroup = {
    ...SETTINGS,
    ARN: 'arn:aws:wafv2:us-east-1:000000000000:regional/rulegroup/common/1',
    Capacity: 50,
    LabelNamespace: 'awswaf:000000000000:rulegroup:common:',
    AvailableLabels: [],
    ConsumedLabels: [],
    ...changes,
  } as unknown as RuleGroup;
  wafMock.on(GetRuleGroupCommand).resolves({ RuleGroup: ruleGroup, LockToken: lockToken });
}

const sent = () => wafMock.commandCalls(UpdateRuleGroupCommand).map((call) => call.args[0].input);
const expectedInput = (changes: object) => ({
  ...SETTINGS,
  Scope: 'REGIONAL',
  LockToken: 'token-1',
  ...changes,
});

beforeEach(() => {
  wafMock.reset();
  storeRuleGroup();
  wafMock.on(UpdateRuleGroupCommand).resolves({});
});

describe('saves of a rule group', () => {
  it('should add a rule and send everything else as it was', async () => {
    const { status } = await send('POST', `${PATH}/rules`, { rule: newRule });

    expect(status).toBe(204);
    expect(sent()).toEqual([expectedInput({ Rules: [rule, { ...newRule, Priority: 1 }] })]);
  });

  it('should keep what somebody else changed when the details change', async () => {
    storeRuleGroup({ Rules: [], Description: 'By somebody else' });

    const { status } = await send('PATCH', PATH, {
      description: 'Used everywhere',
      metricName: 'renamed',
      loaded: { description: 'Used everywhere', metricName: 'common' },
    });

    expect(status).toBe(204);
    expect(sent()).toEqual([
      expectedInput({
        Rules: [],
        Description: 'By somebody else',
        VisibilityConfig: { ...visibility, MetricName: 'renamed' },
      }),
    ]);
  });

  it('should apply the change again after a stale lock token', async () => {
    // Arrange
    wafMock.on(UpdateRuleGroupCommand).callsFakeOnce(() => {
      storeRuleGroup({ Rules: [] }, 'token-2');
      throw wafError('WAFOptimisticLockException');
    });

    // Act
    const { status } = await send('POST', `${PATH}/rules`, { rule: newRule });

    // Assert
    expect(status).toBe(204);
    expect(sent()[1]).toEqual(
      expectedInput({ LockToken: 'token-2', Rules: [{ ...newRule, Priority: 0 }] }),
    );
  });

  it.each([
    [
      'metric name',
      { metricName: 'mine' },
      { VisibilityConfig: { ...visibility, MetricName: 'x' } },
    ],
    ['description', { description: 'Mine' }, { Description: 'Theirs' }],
  ])('should refuse a %s that somebody else changed too', async (_what, edit, stored) => {
    storeRuleGroup(stored);
    const loaded = { description: 'Used everywhere', metricName: 'common' };

    const { status } = await send('PATCH', PATH, { ...loaded, ...edit, loaded });

    expect(status).toBe(409);
    expect(sent()).toEqual([]);
  });
});

describe('the name of a metric', () => {
  const metricName = 'shop.eu:web#1/a-b';

  it('should be kept when only the description changes, whatever characters it has', async () => {
    storeRuleGroup({ VisibilityConfig: { ...visibility, MetricName: metricName } });
    const loaded = { description: 'Used everywhere', metricName };

    const { status } = await send('PATCH', PATH, { ...loaded, description: 'New', loaded });

    expect(status).toBe(204);
    expect(sent()[0]).toMatchObject({
      Description: 'New',
      VisibilityConfig: { MetricName: metricName },
    });
  });

  it.each([
    [metricName, 201],
    ['with space', 400],
  ])('should be as WAF takes it for a new rule group: %s', async (name, expected) => {
    wafMock.on(CreateRuleGroupCommand).resolves({ Summary: { Id: '3', Name: 'g' } });

    const { status } = await send('POST', '/rule-groups', {
      name: 'g',
      scope: 'REGIONAL',
      description: null,
      capacity: 10,
      metricName: name,
      rules: [],
    });

    expect(status).toBe(expected);
  });
});

describe('a rule with new addresses', () => {
  const ARN = 'arn:aws:wafv2:us-east-1:000000000000:regional/ipset/ips/2';
  const body = {
    rule: { ...newRule, Statement: { IPSetReferenceStatement: { ARN: 'new-ip-set' } } },
    newIpSet: { name: 'ips', addressVersion: 'IPV4', addresses: ['192.0.2.0/24'] },
  };

  beforeEach(() => {
    wafMock
      .on(CreateIPSetCommand)
      .resolves({ Summary: { Id: '2', Name: 'ips', ARN, LockToken: 'ips-token' } });
    wafMock.on(DeleteIPSetCommand).resolves({});
  });

  it('should create an IP set and use it in the rule', async () => {
    const { status } = await send('POST', `${PATH}/rules`, body);

    expect(status).toBe(204);
    expect(sent()[0]?.Rules?.[1]?.Statement).toEqual({ IPSetReferenceStatement: { ARN } });
    expect(wafMock.commandCalls(DeleteIPSetCommand)).toHaveLength(0);
  });

  it('should delete the IP set when the rule is refused', async () => {
    wafMock.on(UpdateRuleGroupCommand).rejects(wafError('WAFInvalidParameterException', 'Full'));

    const { status, body: answer } = await send('POST', `${PATH}/rules`, body);

    expect(status).toBe(400);
    expect(answer.error.message).toBe('Full');
    expect(wafMock.commandCalls(DeleteIPSetCommand)[0]?.args[0].input).toMatchObject({
      Id: '2',
      LockToken: 'ips-token',
    });
  });

  it('should say when that IP set stays because it could not be deleted', async () => {
    wafMock.on(UpdateRuleGroupCommand).rejects(wafError('WAFInvalidParameterException', 'Full'));
    wafMock.on(DeleteIPSetCommand).rejects(wafError('WAFInternalErrorException', 'Busy'));

    const { body: answer } = await send('POST', `${PATH}/rules`, body);

    expect(answer.error.message).toBe('Full. The new IP set ips could not be deleted again.');
  });

  it('should say what to do when an earlier rule left an IP set with this name', async () => {
    wafMock.on(CreateIPSetCommand).rejects(wafError('WAFDuplicateItemException', 'Duplicate'));

    const { status, body: answer } = await send('POST', `${PATH}/rules`, body);

    expect(status).toBe(409);
    expect(answer.error.message).toBe(
      'An IP set with the name ips already exists. Choose it in the rule, or give the rule another name.',
    );
    expect(sent()).toEqual([]);
  });
});

describe('the list of rule groups', () => {
  it('should read on with the marker after a full page', async () => {
    const fullPage = Array.from({ length: 100 }, (_, index) => ({ Id: `${index}` }));
    wafMock
      .on(ListRuleGroupsCommand, { Scope: 'REGIONAL', NextMarker: undefined })
      .resolves({ RuleGroups: fullPage, NextMarker: 'page 1' })
      .on(ListRuleGroupsCommand, { Scope: 'REGIONAL', NextMarker: 'page 1' })
      .resolves({ RuleGroups: [{ Id: '100' }], NextMarker: 'page 2' })
      .on(ListRuleGroupsCommand, { Scope: 'CLOUDFRONT' })
      .resolves({});

    const { body } = await send('GET', '/rule-groups');

    expect(body.ruleGroups).toHaveLength(101);
    expect(body.ruleGroups[100].id).toBe('100');
  });

  it('should leave out a group that was deleted since the list was read', async () => {
    wafMock
      .on(ListRuleGroupsCommand, { Scope: 'REGIONAL' })
      .resolves({
        RuleGroups: [
          { Id: '1', Name: 'common' },
          { Id: '2', Name: 'gone' },
        ],
      })
      .on(ListRuleGroupsCommand, { Scope: 'CLOUDFRONT' })
      .resolves({})
      .on(GetRuleGroupCommand, { Id: '2' })
      .rejects(wafError('WAFNonexistentItemException'));

    const { body } = await send('GET', '/rule-groups');

    expect(body.ruleGroups).toMatchObject([{ name: 'common', ruleCount: 1, capacity: 50 }]);
  });

  it('should create a group with its rules in order', async () => {
    wafMock.on(CreateRuleGroupCommand).resolves({ Summary: { Id: '3', Name: 'g' } });

    const { status } = await send('POST', '/rule-groups', {
      name: 'g',
      scope: 'REGIONAL',
      description: null,
      capacity: 10,
      metricName: 'g',
      rules: [newRule, { ...newRule, Name: 'second' }],
    });

    expect(status).toBe(201);
    const [call] = wafMock.commandCalls(CreateRuleGroupCommand);
    expect(call?.args[0].input).toMatchObject({
      Capacity: 10,
      Rules: [{ Priority: 0 }, { Priority: 1 }],
    });
  });
});
