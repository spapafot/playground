import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent, { type UserEvent } from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import type { RulePanelId } from '../waf-paths';
import { wafPaths } from '../waf-paths';
import {
  headerRule,
  rateRule,
  WEB_ACL_ROUTE,
  webAclDetail,
  webAclKey,
  webAclRoutes,
} from '../waf-test-data';
import type { RuleJson } from '../waf-types';

const RULES_ROUTE = `${WEB_ACL_ROUTE}/rules`;
const IP_SET_ARN = 'arn:aws:wafv2:us-east-1:000000000000:regional/ipset/office/1';
const COMMON_GROUP_ROUTE =
  '/api/waf/managed-rule-groups/AWS/AWSManagedRulesCommonRuleSet?scope=REGIONAL';

const commonGroup = {
  body: {
    managedRuleGroup: {
      vendorName: 'AWS',
      name: 'AWSManagedRulesCommonRuleSet',
      capacity: 700,
      rules: [
        { name: 'NoUserAgent_HEADER', action: 'Block' },
        { name: 'SizeRestrictions_BODY', action: 'Block' },
      ],
      labels: ['awswaf:managed:aws:core-rule-set:NoUserAgent_Header'],
      defaultVersion: 'Version_1.22',
      versions: ['Version_1.21', 'Version_1.22'],
    },
  },
};

const routes = {
  ...webAclRoutes,
  [`${WEB_ACL_ROUTE}/rule-capacities`]: {
    body: { capacities: { 'block-coffee': 2, 'per-client': 2 } },
  },
  'POST /api/waf/capacity': { body: { capacity: 12 } },
  '/api/waf/ip-sets': {
    body: {
      ipSets: [
        { scope: 'REGIONAL', name: 'office', id: '1', arn: IP_SET_ARN, description: null },
        { scope: 'CLOUDFRONT', name: 'global-set', id: '2', arn: 'arn:2', description: null },
      ],
    },
  },
  '/api/waf/managed-rule-groups?scope=REGIONAL': {
    body: {
      managedRuleGroups: [
        {
          vendorName: 'AWS',
          name: 'AWSManagedRulesCommonRuleSet',
          description: 'Common attacks',
          isVersioned: true,
          capacity: 700,
        },
        {
          vendorName: 'AWS',
          name: 'AWSManagedRulesBotControlRuleSet',
          description: 'Bots',
          isVersioned: true,
          capacity: 50,
        },
      ],
    },
  },
  [COMMON_GROUP_ROUTE]: commonGroup,
  [`${COMMON_GROUP_ROUTE}&version=Version_1.21`]: commonGroup,
  [`POST ${RULES_ROUTE}`]: { status: 204 },
  [`PUT ${RULES_ROUTE}`]: { status: 204 },
};

const detailWith = (...rules: RuleJson[]) => ({
  body: {
    webAcl: { ...webAclDetail, document: { ...webAclDetail.document, Rules: rules } },
  },
});

const openPanel = (panel: RulePanelId, item?: string) =>
  renderApp(wafPaths.webAcl(webAclKey, panel, item));

async function choose(user: UserEvent, label: RegExp | string, option: RegExp | string) {
  await user.click(await screen.findByRole('button', { name: label }));
  await user.click(await screen.findByRole('option', { name: option }));
}

const typeName = async (user: UserEvent, name: string) =>
  user.type(await screen.findByRole('textbox', { name: 'Rule name' }), name);

describe('a new rule', () => {
  it('should lead from the list of rules to the form of the chosen type', async () => {
    const user = userEvent.setup();
    mockApi(routes);
    openPanel('rules');

    await user.click(await screen.findByRole('button', { name: 'Add rule' }));
    await user.click(await screen.findByRole('button', { name: 'Next' }));
    await user.click(await screen.findByRole('radio', { name: /Geo-based rule/ }));
    await user.click(screen.getByRole('button', { name: 'Next' }));

    expect(
      await screen.findByRole('heading', { name: 'Add geo-based rule for shop' }),
    ).toBeInTheDocument();
    expect(await screen.findByText(/come from 127\.0\.0\.1/)).toBeInTheDocument();
  });

  it('should create an IP set for the addresses that were typed in', async () => {
    const user = userEvent.setup();
    const fetchMock = mockApi(routes);
    openPanel('add-ip-rule');

    await typeName(user, 'office');
    fireEvent.change(screen.getByRole('textbox', { name: 'IP addresses (CIDR format)' }), {
      target: { value: '192.0.2.0/24\n198.51.100.7/32\n' },
    });
    await user.click(screen.getByRole('checkbox', { name: 'Negate statement results' }));
    await user.click(screen.getByRole('button', { name: 'Add rule' }));

    expect(await screen.findByText('Rule office was saved.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', RULES_ROUTE)).toEqual([
      {
        rule: {
          Name: 'office',
          Statement: {
            NotStatement: { Statement: { IPSetReferenceStatement: { ARN: 'new-ip-set' } } },
          },
          Action: { Block: {} },
          VisibilityConfig: {
            SampledRequestsEnabled: true,
            CloudWatchMetricsEnabled: true,
            MetricName: 'office',
          },
        },
        newIpSet: {
          name: 'office-addresses',
          addressVersion: 'IPV4',
          addresses: ['192.0.2.0/24', '198.51.100.7/32'],
        },
      },
    ]);
  });

  it('should refuse addresses without a prefix length', async () => {
    const user = userEvent.setup();
    const fetchMock = mockApi(routes);
    openPanel('add-ip-rule');

    await typeName(user, 'office');
    const addresses = screen.getByRole('textbox', { name: 'IP addresses (CIDR format)' });
    fireEvent.change(addresses, { target: { value: '192.0.2.1' } });
    await user.click(screen.getByRole('button', { name: 'Add rule' }));

    expect(addresses).toBeInvalid();
    expect(getRequestBodies(fetchMock, 'POST', RULES_ROUTE)).toEqual([]);
  });

  it('should offer only the IP sets of the scope of the web ACL', async () => {
    const user = userEvent.setup();
    const fetchMock = mockApi(routes);
    openPanel('add-ip-rule');

    await typeName(user, 'office');
    await user.click(screen.getByRole('checkbox', { name: 'Use existing IP set' }));
    await user.click(screen.getByRole('button', { name: /IP address list/ }));
    expect(screen.queryByRole('option', { name: /global-set/ })).not.toBeInTheDocument();
    await user.click(await screen.findByRole('option', { name: /office/ }));
    await user.click(screen.getByRole('button', { name: 'Add rule' }));

    await screen.findByText('Rule office was saved.');
    expect(getRequestBodies(fetchMock, 'POST', RULES_ROUTE)).toEqual([
      {
        rule: expect.objectContaining({
          Statement: { IPSetReferenceStatement: { ARN: IP_SET_ARN } },
        }) as RuleJson,
      },
    ]);
  });

  it('should add a rate-based rule and show what it costs before the save', async () => {
    const user = userEvent.setup();
    const fetchMock = mockApi(routes);
    openPanel('add-rate-rule');

    await typeName(user, 'limit');
    await user.click(screen.getByRole('button', { name: 'Add rule' }));
    const limit = screen.getByRole('spinbutton', { name: 'Rate limit' });
    expect(limit).toBeInvalid();
    await user.type(limit, '100');
    await choose(user, /Evaluation window/, '1 minute');

    expect(
      await screen.findByText(/Web ACL capacity units \(WCUs\) of the rule: 12\./),
    ).toBeInTheDocument();
    expect(screen.getByText('16 / 5000')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Add rule' }));

    await screen.findByText('Rule limit was saved.');
    expect(getRequestBodies(fetchMock, 'POST', RULES_ROUTE)).toEqual([
      {
        rule: expect.objectContaining({
          Statement: {
            RateBasedStatement: { Limit: 100, EvaluationWindowSec: 60, AggregateKeyType: 'IP' },
          },
        }) as RuleJson,
      },
    ]);
  });

  it('should open the configuration of a rate-based rule when it has the error', async () => {
    const user = userEvent.setup();
    const fetchMock = mockApi(routes);
    openPanel('add-rate-rule');
    await user.type(await screen.findByRole('textbox', { name: 'Rule name' }), 'slow-down');
    await user.click(screen.getByRole('radio', { name: /^Count all/ }));
    const section = screen.getByRole('button', { name: 'Rule configuration' });
    await user.click(section);
    expect(section).toHaveAttribute('aria-expanded', 'false');

    await user.click(screen.getByRole('button', { name: 'Add rule' }));

    expect(section).toHaveAttribute('aria-expanded', 'true');
    expect(getRequestBodies(fetchMock, 'POST', RULES_ROUTE)).toEqual([]);
  });

  it('should open the custom response and the labels when they have the error', async () => {
    const user = userEvent.setup();
    const fetchMock = mockApi(routes);
    openPanel('build-rule');
    await typeName(user, 'closed-parts');
    await user.click(screen.getByRole('checkbox', { name: 'Enable' }));
    const code = screen.getByRole('textbox', { name: 'Response code' });
    await user.clear(code);
    await user.type(code, '99');
    await user.click(screen.getByRole('button', { name: 'Add label' }));
    const sections = [/^Custom response/, /^Add labels/].map((name) =>
      screen.getByRole('button', { name, expanded: true }),
    );
    for (const section of sections) await user.click(section);

    await user.click(screen.getByRole('button', { name: 'Add rule' }));

    for (const section of sections) expect(section).toHaveAttribute('aria-expanded', 'true');
    expect(getRequestBodies(fetchMock, 'POST', RULES_ROUTE)).toEqual([]);

    // The first correct character must not close the section below the cursor
    await user.clear(code);
    await user.type(code, '403');
    await user.type(screen.getByRole('textbox', { name: 'Label 1' }), 'seen');

    for (const section of sections) expect(section).toHaveAttribute('aria-expanded', 'true');
  });

  it('should build a rule from two statements', async () => {
    const user = userEvent.setup();
    const fetchMock = mockApi(routes);
    openPanel('build-rule');

    await typeName(user, 'both');
    await choose(user, /If a request/, 'matches all the statement (AND)');
    const first = screen.getByRole('group', { name: 'Statement 1' });
    const second = screen.getByRole('group', { name: 'Statement 2' });
    await user.click(within(first).getByRole('button', { name: /Inspect/ }));
    await user.click(await screen.findByRole('option', { name: 'Has a label' }));
    await user.type(within(first).getByRole('textbox', { name: 'Match key' }), 'shop:seen');
    await user.click(within(first).getByRole('checkbox', { name: 'Negate statement results' }));
    await user.click(within(second).getByRole('button', { name: /Inspect/ }));
    await user.click(await screen.findByRole('option', { name: 'URI path' }));
    await user.type(within(second).getByRole('textbox', { name: 'String to match' }), '/admin');
    await user.click(screen.getByRole('button', { name: 'Add rule' }));

    await screen.findByText('Rule both was saved.');
    expect(getRequestBodies(fetchMock, 'POST', RULES_ROUTE)).toEqual([
      {
        rule: expect.objectContaining({
          Statement: {
            AndStatement: {
              Statements: [
                {
                  NotStatement: {
                    Statement: { LabelMatchStatement: { Scope: 'LABEL', Key: 'shop:seen' } },
                  },
                },
                {
                  ByteMatchStatement: {
                    FieldToMatch: { UriPath: {} },
                    PositionalConstraint: 'EXACTLY',
                    SearchString: '/admin',
                    TextTransformations: [{ Priority: 0, Type: 'NONE' }],
                  },
                },
              ],
            },
          },
        }) as RuleJson,
      },
    ]);
  });

  it('should add a managed rule group with another version and an override', async () => {
    const user = userEvent.setup();
    const fetchMock = mockApi(routes);
    openPanel('add-managed-group');

    await user.click(await screen.findByRole('link', { name: 'Core rule set' }));
    await choose(user, /Version/, 'Version_1.21');
    await choose(user, /Action of NoUserAgent_HEADER/, /^Count/);
    await user.click(screen.getByRole('button', { name: 'Add rule' }));

    await screen.findByText('Rule AWS-AWSManagedRulesCommonRuleSet was saved.');
    expect(getRequestBodies(fetchMock, 'POST', RULES_ROUTE)).toEqual([
      {
        rule: {
          Name: 'AWS-AWSManagedRulesCommonRuleSet',
          Statement: {
            ManagedRuleGroupStatement: {
              VendorName: 'AWS',
              Name: 'AWSManagedRulesCommonRuleSet',
              Version: 'Version_1.21',
              RuleActionOverrides: [{ Name: 'NoUserAgent_HEADER', ActionToUse: { Count: {} } }],
            },
          },
          OverrideAction: { None: {} },
          VisibilityConfig: {
            SampledRequestsEnabled: true,
            CloudWatchMetricsEnabled: true,
            MetricName: 'AWS-AWSManagedRulesCommonRuleSet',
          },
        },
      },
    ]);
  });

  it('should say that a managed group blocks the local address of a load balancer', async () => {
    const name = 'AWSManagedRulesKnownBadInputsRuleSet';
    mockApi({
      ...routes,
      [`/api/waf/managed-rule-groups/AWS/${name}?scope=REGIONAL`]: {
        body: { managedRuleGroup: { vendorName: 'AWS', name, capacity: 200, rules: [] } },
      },
    });

    renderApp(wafPaths.webAcl(webAclKey, 'managed-group', `AWS/${name}`));

    expect(
      await screen.findByText(
        /blocks every request whose Host header is localhost or 127\.0\.0\.1/,
      ),
    ).toBeInTheDocument();
  });

  it('should not give the metric of a new rule a name that WAF uses itself', async () => {
    const user = userEvent.setup();
    const fetchMock = mockApi(routes);
    openPanel('add-rate-rule');

    await typeName(user, 'ALL');
    await user.type(screen.getByRole('spinbutton', { name: 'Rate limit' }), '100');
    await user.click(screen.getByRole('button', { name: 'Add rule' }));

    expect(await screen.findByText(/AWS WAF uses this name for metrics/)).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', RULES_ROUTE)).toEqual([]);
  });

  it('should show why WAF would refuse the rule before it is saved', async () => {
    const user = userEvent.setup();
    mockApi({
      ...routes,
      'POST /api/waf/capacity': {
        status: 400,
        body: errorBody('WAFInvalidParameterException', 'The limit is not valid'),
      },
    });
    openPanel('add-rate-rule');

    await typeName(user, 'limit');
    await user.type(screen.getByRole('spinbutton', { name: 'Rate limit' }), '100');

    expect(await screen.findByText(/The limit is not valid/)).toBeInTheDocument();
  });
});

describe('a stored rule', () => {
  it('should send the rule with only the changed field, and the rule it was opened with', async () => {
    const user = userEvent.setup();
    const stored: RuleJson = {
      ...headerRule,
      CaptchaConfig: { ImmunityTimeProperty: { ImmunityTime: 600 } },
      FutureSetting: { Value: 1 },
    };
    const fetchMock = mockApi({
      ...routes,
      [`GET ${WEB_ACL_ROUTE}`]: detailWith(stored, rateRule),
    });
    openPanel('rule', 'block-coffee');

    fireEvent.change(await screen.findByRole('textbox', { name: 'String to match' }), {
      target: { value: 'denied' },
    });
    await user.click(screen.getByRole('button', { name: 'Save rule' }));

    await screen.findByText('Rule block-coffee was saved.');
    const statement = stored.Statement.ByteMatchStatement as object;
    expect(getRequestBodies(fetchMock, 'PUT', RULES_ROUTE)).toEqual([
      {
        rule: {
          ...stored,
          Statement: { ByteMatchStatement: { ...statement, SearchString: 'denied' } },
        },
        loaded: stored,
      },
    ]);
  });

  it('should open a rule that the fields cannot show as JSON, and save the rest of it', async () => {
    const user = userEvent.setup();
    const stored: RuleJson = {
      ...headerRule,
      Statement: { FutureStatement: { Mode: 'NEW', Limits: [1, 2] } },
    };
    const fetchMock = mockApi({ ...routes, [`GET ${WEB_ACL_ROUTE}`]: detailWith(stored) });
    openPanel('rule', 'block-coffee');

    const editor = await screen.findByRole('textbox', { name: 'Rule JSON' });
    expect(screen.getByText(/A save keeps everything that you don't/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Visual' })).toHaveAttribute('aria-disabled', 'true');
    const edited = { ...stored, Action: { Count: {} } };
    fireEvent.change(editor, { target: { value: JSON.stringify(edited) } });
    await user.click(screen.getByRole('button', { name: 'Save rule' }));

    await screen.findByText('Rule block-coffee was saved.');
    expect(getRequestBodies(fetchMock, 'PUT', RULES_ROUTE)).toEqual([
      { rule: edited, loaded: stored },
    ]);
  });

  it('should carry the changes from one editor to the other', async () => {
    const user = userEvent.setup();
    mockApi(routes);
    openPanel('rule', 'block-coffee');

    fireEvent.change(await screen.findByRole('textbox', { name: 'String to match' }), {
      target: { value: 'denied' },
    });
    await user.click(screen.getByRole('button', { name: 'JSON' }));
    const editor = await screen.findByRole<HTMLTextAreaElement>('textbox', { name: 'Rule JSON' });
    expect(editor.value).toContain('"SearchString": "denied"');
    fireEvent.change(editor, {
      target: { value: editor.value.replace('x-order-type', 'x-other') },
    });
    await user.click(screen.getByRole('button', { name: 'Visual' }));

    expect(await screen.findByRole('textbox', { name: 'Header field name' })).toHaveValue(
      'x-other',
    );
  });

  it.each([
    ['no JSON', '{"Name": '],
    ['a list', '[]'],
    ['a key twice', '{"Name":"a","Name":"b","Statement":{}}'],
    ['no statement', '{"Name":"a"}'],
  ])('should not send %s', async (_name, text) => {
    const user = userEvent.setup();
    const fetchMock = mockApi(routes);
    openPanel('rule', 'block-coffee');

    await user.click(await screen.findByRole('button', { name: 'JSON' }));
    fireEvent.change(await screen.findByRole('textbox', { name: 'Rule JSON' }), {
      target: { value: text },
    });
    await user.click(screen.getByRole('button', { name: 'Save rule' }));

    expect(getRequestBodies(fetchMock, 'PUT', RULES_ROUTE)).toEqual([]);
  });

  it('should show the stored rule when somebody else changed it, and replace it then', async () => {
    const user = userEvent.setup();
    const changed: RuleJson = { ...headerRule, Action: { Block: { Elsewhere: 1 } } };
    let isChanged = false;
    const fetchMock = mockApi({
      ...routes,
      [`GET ${WEB_ACL_ROUTE}`]: () => detailWith(isChanged ? changed : headerRule),
      [`PUT ${RULES_ROUTE}`]: () => {
        if (isChanged) return { status: 204 };
        isChanged = true;
        return { status: 409, body: errorBody('ChangedSinceOpened', 'It changed') };
      },
    });
    openPanel('rule', 'block-coffee');
    fireEvent.change(await screen.findByRole('textbox', { name: 'String to match' }), {
      target: { value: 'denied' },
    });

    await user.click(screen.getByRole('button', { name: 'Save rule' }));
    expect(await screen.findByLabelText('stored rule')).toHaveTextContent('Elsewhere');
    expect(screen.getByRole('textbox', { name: 'String to match' })).toHaveValue('denied');
    await user.click(screen.getByRole('button', { name: 'Save rule' }));

    await screen.findByText('Rule block-coffee was saved.');
    const [, second] = getRequestBodies(fetchMock, 'PUT', RULES_ROUTE) as { loaded: RuleJson }[];
    expect(second?.loaded).toEqual(changed);
  });

  describe('that somebody else changed and moved', () => {
    const changed: RuleJson = { ...headerRule, Priority: 7, Action: { Count: {} } };

    function mockChangedRule() {
      let isChanged = false;
      return mockApi({
        ...routes,
        [`GET ${WEB_ACL_ROUTE}`]: () => detailWith(isChanged ? changed : headerRule),
        [`PUT ${RULES_ROUTE}`]: () => {
          if (isChanged) return { status: 204 };
          isChanged = true;
          return { status: 409, body: errorBody('ChangedSinceOpened', 'It changed') };
        },
      });
    }

    async function saveTwice(user: UserEvent) {
      await user.click(screen.getByRole('button', { name: 'Save rule' }));
      await screen.findByLabelText('stored rule');
      await user.click(screen.getByRole('button', { name: 'Save rule' }));
      await screen.findByText('Rule block-coffee was saved.');
    }

    it('should stay in its new place', async () => {
      const user = userEvent.setup();
      const fetchMock = mockChangedRule();
      openPanel('rule', 'block-coffee');
      fireEvent.change(await screen.findByRole('textbox', { name: 'String to match' }), {
        target: { value: 'tea' },
      });

      await saveTwice(user);

      expect(getRequestBodies(fetchMock, 'PUT', RULES_ROUTE)[1]).toMatchObject({
        rule: { Priority: 7, Action: { Block: {} } },
        loaded: changed,
      });
    });

    it('should move when the user typed another priority', async () => {
      const user = userEvent.setup();
      const fetchMock = mockChangedRule();
      openPanel('rule', 'block-coffee');
      await user.click(await screen.findByRole('button', { name: 'JSON' }));
      fireEvent.change(await screen.findByRole('textbox', { name: 'Rule JSON' }), {
        target: { value: JSON.stringify({ ...headerRule, Priority: 3 }) },
      });

      await saveTwice(user);

      expect(getRequestBodies(fetchMock, 'PUT', RULES_ROUTE)[1]).toMatchObject({
        rule: { Priority: 3 },
        loaded: changed,
      });
    });
  });

  it('should open a rule with an action that has no field as JSON', async () => {
    const monetized: RuleJson = {
      ...headerRule,
      Action: { Monetize: { PriceMultiplier: '2' } },
    };
    mockApi({ ...routes, [`GET ${WEB_ACL_ROUTE}`]: detailWith(monetized) });
    openPanel('rule', 'block-coffee');

    const editor = await screen.findByRole<HTMLTextAreaElement>('textbox', { name: 'Rule JSON' });
    expect(editor.value).toContain('"Monetize"');
    expect(screen.getByRole('button', { name: 'Visual' })).toHaveAttribute('aria-disabled', 'true');
  });

  it.each([
    [
      'a label with a reserved name and an AND with one statement',
      {
        ...headerRule,
        Statement: { AndStatement: { Statements: [headerRule.Statement] } },
        RuleLabels: [{ Name: 'managed:thing' }],
      },
    ],
    [
      'a rate limit below the smallest one',
      {
        ...rateRule,
        Name: 'block-coffee',
        Statement: {
          RateBasedStatement: { Limit: 5, EvaluationWindowSec: 300, AggregateKeyType: 'IP' },
        },
      },
    ],
  ])('should save another change of a rule with %s', async (_what, stored) => {
    const user = userEvent.setup();
    const fetchMock = mockApi({
      ...routes,
      [`GET ${WEB_ACL_ROUTE}`]: detailWith(stored as RuleJson),
    });
    openPanel('rule', 'block-coffee');

    await choose(user, /^Action\b/, /^Allow/);
    await user.click(screen.getByRole('button', { name: 'Save rule' }));

    await screen.findByText('Rule block-coffee was saved.');
    expect(getRequestBodies(fetchMock, 'PUT', RULES_ROUTE)).toEqual([
      { rule: { ...stored, Action: { Allow: {} } }, loaded: stored },
    ]);
  });

  it('should save a rule group whose rule has a label that no field shows', async () => {
    const user = userEvent.setup();
    const stored = {
      Name: 'common',
      Priority: 0,
      Statement: {
        ManagedRuleGroupStatement: { VendorName: 'AWS', Name: 'AWSManagedRulesCommonRuleSet' },
      },
      OverrideAction: { None: {} },
      RuleLabels: [{ Name: 'aws:x' }],
      VisibilityConfig: headerRule.VisibilityConfig,
    } as RuleJson;
    const fetchMock = mockApi({ ...routes, [`GET ${WEB_ACL_ROUTE}`]: detailWith(stored) });
    openPanel('rule', 'common');

    await choose(user, /Action of NoUserAgent_HEADER/, /^Count/);
    await user.click(screen.getByRole('button', { name: 'Save rule' }));

    await screen.findByText('Rule common was saved.');
    const [sent] = getRequestBodies(fetchMock, 'PUT', RULES_ROUTE) as { rule: RuleJson }[];
    expect(sent?.rule.RuleLabels).toEqual([{ Name: 'aws:x' }]);
  });

  it('should add the rule again when somebody else deleted it', async () => {
    const user = userEvent.setup();
    let isDeleted = false;
    const fetchMock = mockApi({
      ...routes,
      [`GET ${WEB_ACL_ROUTE}`]: () => (isDeleted ? detailWith() : detailWith(headerRule)),
      [`PUT ${RULES_ROUTE}`]: () => {
        isDeleted = true;
        return { status: 409, body: errorBody('ChangedSinceOpened', 'It was removed') };
      },
    });
    openPanel('rule', 'block-coffee');

    await user.click(await screen.findByRole('button', { name: 'Save rule' }));
    expect(await screen.findByText(/It was deleted/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Save rule' }));

    await screen.findByText('Rule block-coffee was saved.');
    const { Priority: priority, ...rule } = headerRule;
    expect(priority).toBe(0);
    expect(getRequestBodies(fetchMock, 'POST', RULES_ROUTE)).toEqual([{ rule }]);
  });

  it('should delete the rule after "delete" was typed', async () => {
    const user = userEvent.setup();
    const fetchMock = mockApi({
      ...routes,
      [`DELETE ${RULES_ROUTE}/block-coffee`]: { status: 204 },
    });
    openPanel('rule', 'block-coffee');

    await user.click(await screen.findByRole('button', { name: 'Delete' }));
    const dialog = await screen.findByRole('dialog', { name: 'Delete block-coffee' });
    await user.type(within(dialog).getByRole('textbox'), 'delete');
    await user.click(within(dialog).getByRole('button', { name: 'Delete' }));

    await waitFor(() =>
      expect(getRequestBodies(fetchMock, 'DELETE', `${RULES_ROUTE}/block-coffee`)).toHaveLength(1),
    );
    expect(
      await screen.findByRole('heading', { name: 'Manage rules for shop' }),
    ).toBeInTheDocument();
  });

  it('should say when the rule of the address does not exist', async () => {
    mockApi(routes);

    openPanel('rule', 'gone');

    expect(await screen.findByText(/There is no rule gone/)).toBeInTheDocument();
  });
});
