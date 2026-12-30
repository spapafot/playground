import { describe, expect, it } from 'vitest';

import type { RuleJson, WafJson } from '../waf-types';
import { headerRule } from '../waf-test-data';
import { withCombination } from './combined-draft';
import {
  buildRule,
  findRuleErrors,
  hasRuleErrors,
  newCustomDraft,
  newRateDraft,
  toRuleDraft,
} from './rule-draft';

const NONE = [{ Priority: 0, Type: 'NONE' }];
const byteMatch = (fieldToMatch: WafJson): WafJson => ({
  ByteMatchStatement: {
    FieldToMatch: fieldToMatch,
    PositionalConstraint: 'CONTAINS',
    SearchString: ' two words ',
    TextTransformations: [
      { Priority: 0, Type: 'URL_DECODE' },
      { Priority: 7, Type: 'LOWERCASE' },
    ],
  },
});
const geo: WafJson = { GeoMatchStatement: { CountryCodes: ['US', 'GR'] } };
const not = (statement: WafJson): WafJson => ({ NotStatement: { Statement: statement } });
const ruleWith = (statement: WafJson, members: WafJson = {}): RuleJson => ({
  ...headerRule,
  Statement: statement,
  ...members,
});
const groupRule = (statement: WafJson, overrideAction: WafJson = { None: {} }): RuleJson => ({
  Name: 'group',
  Priority: 3,
  Statement: statement,
  OverrideAction: overrideAction,
  VisibilityConfig: headerRule.VisibilityConfig,
});

const SHOWN_STATEMENTS: [string, WafJson][] = [
  ['countries', geo],
  [
    'countries of the address in a header',
    {
      GeoMatchStatement: {
        CountryCodes: ['US'],
        ForwardedIPConfig: { HeaderName: 'X-Real-IP', FallbackBehavior: 'NO_MATCH' },
      },
    },
  ],
  ['an IP set', { IPSetReferenceStatement: { ARN: 'arn:ip-set' } }],
  [
    'an IP set with an address in a header',
    {
      IPSetReferenceStatement: {
        ARN: 'arn:ip-set',
        IPSetForwardedIPConfig: {
          HeaderName: 'X-Forwarded-For',
          FallbackBehavior: 'MATCH',
          Position: 'ANY',
        },
      },
    },
  ],
  ['ASNs', { AsnMatchStatement: { AsnList: [64496, 64511] } }],
  ['a label', { LabelMatchStatement: { Scope: 'NAMESPACE', Key: 'shop:' } }],
  ['a header', byteMatch({ SingleHeader: { Name: 'x-order-type' } })],
  ['a query argument', byteMatch({ SingleQueryArgument: { Name: 'id' } })],
  ['all query arguments', byteMatch({ AllQueryArguments: {} })],
  ['the path', byteMatch({ UriPath: {} })],
  ['the query string', byteMatch({ QueryString: {} })],
  ['the method', byteMatch({ Method: {} })],
  ['the body', byteMatch({ Body: { OversizeHandling: 'NO_MATCH' } })],
  ['the body without a rule for long ones', byteMatch({ Body: {} })],
  [
    'all headers',
    byteMatch({
      Headers: { MatchPattern: { All: {} }, MatchScope: 'KEY', OversizeHandling: 'MATCH' },
    }),
  ],
  [
    'some cookies',
    byteMatch({
      Cookies: {
        MatchPattern: { ExcludedCookies: ['session', 'theme'] },
        MatchScope: 'ALL',
        OversizeHandling: 'CONTINUE',
      },
    }),
  ],
  [
    'elements of a JSON body',
    byteMatch({
      JsonBody: {
        MatchPattern: { IncludedPaths: ['/user/name'] },
        MatchScope: 'VALUE',
        InvalidFallbackBehavior: 'EVALUATE_AS_STRING',
        OversizeHandling: 'CONTINUE',
      },
    }),
  ],
  ['a JA3 fingerprint', byteMatch({ JA3Fingerprint: { FallbackBehavior: 'MATCH' } })],
  ['the order of the headers', byteMatch({ HeaderOrder: { OversizeHandling: 'CONTINUE' } })],
  ['the fragment', byteMatch({ UriFragment: {} })],
  [
    'a regular expression',
    {
      RegexMatchStatement: {
        RegexString: '^/admin',
        FieldToMatch: { UriPath: {} },
        TextTransformations: NONE,
      },
    },
  ],
  [
    'a regex pattern set',
    {
      RegexPatternSetReferenceStatement: {
        ARN: 'arn:patterns',
        FieldToMatch: { UriPath: {} },
        TextTransformations: NONE,
      },
    },
  ],
  [
    'a size',
    {
      SizeConstraintStatement: {
        FieldToMatch: { QueryString: {} },
        ComparisonOperator: 'GT',
        Size: 100,
        TextTransformations: NONE,
      },
    },
  ],
  [
    'SQL injection',
    {
      SqliMatchStatement: {
        FieldToMatch: { QueryString: {} },
        TextTransformations: NONE,
        SensitivityLevel: 'HIGH',
      },
    },
  ],
  [
    'cross-site scripting',
    { XssMatchStatement: { FieldToMatch: { QueryString: {} }, TextTransformations: NONE } },
  ],
  ['NOT', not(geo)],
  ['AND with a NOT', { AndStatement: { Statements: [geo, not(byteMatch({ UriPath: {} }))] } }],
  ['OR', { OrStatement: { Statements: [geo, geo] } }],
  [
    'a rate of an address',
    { RateBasedStatement: { Limit: 100, EvaluationWindowSec: 60, AggregateKeyType: 'IP' } },
  ],
  [
    'a rate by own keys in some requests',
    {
      RateBasedStatement: {
        Limit: 100,
        AggregateKeyType: 'CUSTOM_KEYS',
        ForwardedIPConfig: { HeaderName: 'X-Forwarded-For', FallbackBehavior: 'MATCH' },
        CustomKeys: [
          { ForwardedIP: {} },
          { Header: { Name: 'x-tenant', TextTransformations: NONE } },
          { LabelNamespace: { Namespace: 'shop:' } },
          { JA4Fingerprint: { FallbackBehavior: 'NO_MATCH' } },
          { HTTPMethod: {} },
        ],
        ScopeDownStatement: { AndStatement: { Statements: [geo, geo] } },
      },
    },
  ],
];

describe('toRuleDraft', () => {
  it.each(SHOWN_STATEMENTS)('should show %s and give the same rule back', (_name, statement) => {
    const rule = ruleWith(statement, { RuleLabels: [{ Name: 'shop:seen' }] });

    const draft = toRuleDraft(rule);

    expect(draft && buildRule(draft, { base: rule, isNew: false })).toEqual(rule);
  });

  it.each([
    [
      'a managed group with a version, a scope and overrides',
      groupRule(
        {
          ManagedRuleGroupStatement: {
            VendorName: 'AWS',
            Name: 'AWSManagedRulesCommonRuleSet',
            Version: 'Version_1.0',
            ScopeDownStatement: geo,
            RuleActionOverrides: [{ Name: 'NoUserAgent_HEADER', ActionToUse: { Count: {} } }],
          },
        },
        { Count: {} },
      ),
    ],
    ['an own group', groupRule({ RuleGroupReferenceStatement: { ARN: 'arn:group' } })],
  ])('should show %s and give the same rule back', (_name, rule) => {
    const draft = toRuleDraft(rule);

    expect(draft && buildRule(draft, { base: rule, isNew: false })).toEqual(rule);
  });

  it.each<[string, RuleJson]>([
    ['a statement type that it does not know', ruleWith({ FutureStatement: { Value: 1 } })],
    [
      'a member that it does not know',
      ruleWith({ GeoMatchStatement: { CountryCodes: ['US'], Future: 1 } }),
    ],
    ['a component that it does not know', ruleWith(byteMatch({ FutureComponent: {} }))],
    [
      'a search text that is no text',
      ruleWith({
        ByteMatchStatement: {
          FieldToMatch: { UriPath: {} },
          PositionalConstraint: 'EXACTLY',
          SearchStringBase64: '/w==',
          TextTransformations: NONE,
        },
      }),
    ],
    [
      'AND inside OR',
      ruleWith({
        OrStatement: { Statements: [geo, { AndStatement: { Statements: [geo, geo] } }] },
      }),
    ],
    ['NOT inside NOT', ruleWith(not(not(geo)))],
    [
      'settings of a managed group',
      groupRule({
        ManagedRuleGroupStatement: {
          VendorName: 'AWS',
          Name: 'AWSManagedRulesBotControlRuleSet',
          ManagedRuleGroupConfigs: [
            { AWSManagedRulesBotControlRuleSet: { InspectionLevel: 'COMMON' } },
          ],
        },
      }),
    ],
    [
      'an override with an own response',
      groupRule({
        RuleGroupReferenceStatement: {
          ARN: 'arn:group',
          RuleActionOverrides: [
            { Name: 'one', ActionToUse: { Block: { CustomResponse: { ResponseCode: 404 } } } },
          ],
        },
      }),
    ],
  ])('should leave a rule with %s to the JSON editor', (_name, rule) => {
    expect(toRuleDraft(rule)).toBeNull();
  });
});

describe('buildRule', () => {
  it('should keep every member of the rule that has no field', () => {
    const rule = ruleWith(geo, {
      Priority: 40,
      CaptchaConfig: { ImmunityTimeProperty: { ImmunityTime: 600 } },
      VisibilityConfig: {
        SampledRequestsEnabled: false,
        CloudWatchMetricsEnabled: false,
        MetricName: 'other',
      },
      Future: { Setting: 1 },
    });
    const draft = toRuleDraft(rule);

    const built = draft && buildRule({ ...draft, name: 'renamed' }, { base: rule, isNew: false });

    expect(built).toEqual({ ...rule, Name: 'renamed' });
  });

  it('should name the metric of a new rule after the rule', () => {
    const rule = buildRule({ ...newRateDraft(), name: 'limit' }, { base: null, isNew: true });

    expect(rule.VisibilityConfig).toEqual({
      SampledRequestsEnabled: true,
      CloudWatchMetricsEnabled: true,
      MetricName: 'limit',
    });
    expect(rule).not.toHaveProperty('Priority');
  });

  it('should let the metric follow when a new rule is renamed after its JSON was edited', () => {
    const rule = buildRule(
      { ...newRateDraft(), name: 'second' },
      { base: { ...headerRule, Name: 'block-coffee' }, isNew: true },
    );

    expect(rule.VisibilityConfig?.MetricName).toBe('second');
  });
});

describe('withCombination', () => {
  it('should keep the first statement and turn a NOT into a negated one', () => {
    const { content } = newCustomDraft({
      combination: 'not',
      statements: [{ ...newStatement(), countries: ['US'] }],
    });
    if (content.kind !== 'custom') throw new Error('It is a custom rule.');

    const { statements } = withCombination(content.statement, 'and');

    expect(statements).toHaveLength(2);
    expect(statements[0]).toMatchObject({ countries: ['US'], isNegated: true });
  });
});

function newStatement() {
  const { content } = newCustomDraft();
  const statement = content.kind === 'custom' ? content.statement.statements[0] : undefined;
  if (!statement) throw new Error('A new rule has a statement.');
  return statement;
}

describe('findRuleErrors', () => {
  const valid = {
    ...newCustomDraft({
      combination: 'one',
      statements: [{ ...newStatement(), countries: ['US'] }],
    }),
    name: 'only-us',
  };

  it('should accept a complete rule', () => {
    expect(hasRuleErrors(findRuleErrors(valid))).toBe(false);
  });

  it.each(['', 'two words', 'a'.repeat(129)])('should refuse the name "%s"', (name) => {
    expect(findRuleErrors({ ...valid, name }).name).toBeDefined();
  });

  it.each(['awswaf:mine', 'a:b:c:d:e:f:g', 'white space', ''])(
    'should refuse the label "%s"',
    (label) => {
      expect(findRuleErrors({ ...valid, labels: [label] }).labels[0]).toBeDefined();
    },
  );

  it('should refuse a rate that is too low and one that counts all requests', () => {
    const { content } = newRateDraft();
    if (content.kind !== 'rate') throw new Error('It is a rate-based rule.');
    const rate = { ...content.rate, limit: '9', aggregation: 'CONSTANT' as const };

    const errors = findRuleErrors({ ...newRateDraft(), content: { kind: 'rate', rate } });

    expect(errors.rate?.limit).toBeDefined();
    expect(errors.rate?.missingScopeDown).toBeDefined();
  });
});
