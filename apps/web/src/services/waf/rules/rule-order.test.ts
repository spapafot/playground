import { describe, expect, it } from 'vitest';

import { headerRule, rateRule } from '../waf-test-data';
import { isInCountMode, mergeOrder, sortedRules } from './rule-order';

describe('sortedRules', () => {
  it('should put the rule with the lowest priority first', () => {
    const rules = sortedRules({ document: { Rules: [rateRule, headerRule] } });

    expect(rules.map((rule) => rule.Name)).toEqual(['block-coffee', 'per-client']);
  });
});

describe('mergeOrder', () => {
  it("should keep the user's order, drop deleted rules and put added ones last", () => {
    expect(mergeOrder(['c', 'a', 'b'], ['a', 'new', 'c'])).toEqual(['c', 'a', 'new']);
  });
});

describe('isInCountMode', () => {
  it('should be true for a rule that counts and for a rule group that only counts', () => {
    expect(isInCountMode(rateRule)).toBe(true);
    expect(isInCountMode({ ...headerRule, Action: undefined, OverrideAction: { Count: {} } })).toBe(
      true,
    );
    expect(isInCountMode(headerRule)).toBe(false);
  });
});
