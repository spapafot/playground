import type { Rule } from '@aws-sdk/client-wafv2';
import { describe, expect, it } from 'vitest';
import { fromRuleJson, type RuleJson, ruleSchema, toRuleJson } from './rule-json.js';

const byteMatch = (searchString: unknown) => ({
  ByteMatchStatement: { SearchString: searchString, PositionalConstraint: 'EXACTLY' },
});
const nestedRule = (searchString: unknown) => ({
  Name: 'a',
  Statement: { NotStatement: { Statement: byteMatch(searchString) } },
});

describe('the JSON of a rule', () => {
  it('should show a search text as text and give its bytes back', () => {
    const stored = nestedRule(new Uint8Array(Buffer.from('grüße'))) as unknown as Rule;

    const json = toRuleJson(stored);

    expect(json).toEqual(nestedRule('grüße'));
    expect(fromRuleJson(json)).toEqual(stored);
  });

  it('should keep the bytes of a search text that is no text', () => {
    const stored = nestedRule(new Uint8Array([0xff, 0x00])) as unknown as Rule;

    const json = toRuleJson(stored);

    expect(JSON.stringify(json)).toContain('"SearchStringBase64":"/wA="');
    expect(fromRuleJson(json)).toEqual(stored);
  });
});

describe('ruleSchema', () => {
  const geo = { GeoMatchStatement: { CountryCodes: ['US'] } };
  const check = (Statement: unknown) => ruleSchema.safeParse({ Name: 'a', Statement }).success;

  it.each([
    ['an empty statement', {}],
    ['a statement with two types', { ...geo, LabelMatchStatement: {} }],
    ['an empty statement inside NOT', { NotStatement: { Statement: {} } }],
    ['an empty statement inside AND', { AndStatement: { Statements: [geo, {}] } }],
    ['an empty scope-down statement', { RateBasedStatement: { ScopeDownStatement: {} } }],
  ])('should refuse %s, which the emulator takes', (_what, statement) => {
    expect(check(statement)).toBe(false);
  });

  it('should keep members that it does not know', () => {
    const rule: RuleJson = {
      Name: 'a',
      Statement: { OrStatement: { Statements: [geo, { FutureStatement: { Level: 1 } }] } },
      FutureSetting: [1],
    };

    expect(ruleSchema.parse(rule)).toEqual(rule);
  });
});
