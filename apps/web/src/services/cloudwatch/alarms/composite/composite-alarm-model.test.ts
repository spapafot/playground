import { describe, expect, it } from 'vitest';

import { buildRule, parseRule } from './composite-alarm-model';

describe('composite alarm model', () => {
  it('should read a rule of conditions joined by one operator back into the builder', () => {
    const rule =
      'ALARM("orders/latency high") AND NOT OK(orders-errors) AND INSUFFICIENT_DATA("x")';

    const parsed = parseRule(rule);

    expect(parsed).toEqual({
      operator: 'AND',
      conditions: [
        { alarmName: 'orders/latency high', state: 'ALARM', negated: false },
        { alarmName: 'orders-errors', state: 'OK', negated: true },
        { alarmName: 'x', state: 'INSUFFICIENT_DATA', negated: false },
      ],
    });
    expect(parsed && buildRule(parsed.conditions, parsed.operator)).toBe(
      'ALARM("orders/latency high") AND NOT OK("orders-errors") AND INSUFFICIENT_DATA("x")',
    );
  });

  it.each([
    ['mixed operators', 'ALARM("a") AND ALARM("b") OR ALARM("c")'],
    ['parentheses', '(ALARM("a") OR ALARM("b")) AND ALARM("c")'],
    ['TRUE', 'TRUE'],
    ['a trailing operator', 'ALARM("a") AND'],
  ])('should leave a rule with %s to the rule editor', (_case, rule) => {
    expect(parseRule(rule)).toBeNull();
  });
});
