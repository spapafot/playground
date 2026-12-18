import { describe, expect, it } from 'vitest';

import { applyInputTransformer, resolveJsonPath } from './input-transformer';

const EVENT = {
  version: '0',
  id: '1',
  'detail-type': 'Thing Happened',
  source: 'orders',
  time: '2026-12-18T08:00:00Z',
  detail: { instance: 'i-123', count: 3, obj: { a: 'b' }, arr: [1, 'two'], flag: true },
};

function transform(template: string, inputPaths: Record<string, string> = {}) {
  return applyInputTransformer({
    event: EVENT,
    inputPaths,
    template,
    ruleName: 'orders-rule',
    ruleArn: 'arn:aws:events:us-east-1:000000000000:rule/orders-rule',
  });
}

describe('resolveJsonPath', () => {
  it('should read dotted names, array indexes and quoted names', () => {
    expect(resolveJsonPath(EVENT, '$.detail.arr[1]')).toBe('two');
    expect(resolveJsonPath(EVENT, '$.detail-type')).toBe('Thing Happened');
    expect(resolveJsonPath(EVENT, "$['detail']['count']")).toBe(3);
    expect(resolveJsonPath(EVENT, '$')).toBe(EVENT);
  });

  it('should return undefined when the path misses', () => {
    expect(resolveJsonPath(EVENT, '$.detail.nothing.deeper')).toBeUndefined();
    expect(resolveJsonPath(EVENT, 'detail')).toBeUndefined();
  });
});

describe('applyInputTransformer', () => {
  it('should insert JSON outside quotes and text inside quotes', () => {
    const result = transform(
      '{"instance": <instance>, "count": "<count>", "obj": <obj>, "missing": <missing>}',
      {
        instance: '$.detail.instance',
        count: '$.detail.count',
        obj: '$.detail.obj',
        missing: '$.detail.nothing',
      },
    );

    expect(result).toEqual({
      output: '{"instance": "i-123", "count": "3", "obj": {"a":"b"}, "missing": ""}',
    });
  });

  it('should fill in the reserved names of the rule and the event', () => {
    const result = transform('{"rule": "<aws.events.rule-name>", "event": <aws.events.event>}');

    expect(result).toEqual({
      output:
        '{"rule": "orders-rule", "event": {"version":"0","id":"1","detail-type":"Thing Happened","source":"orders","time":"2026-12-18T08:00:00Z"}}',
    });
  });

  it('should refuse a placeholder that is not an input path', () => {
    expect(transform('{"a": <unknown>}')).toEqual({
      error: 'The template uses <unknown>, which is not an input path.',
    });
  });

  it('should refuse text that is not in quotes', () => {
    const result = transform('Instance <instance> is ready', { instance: '$.detail.instance' });

    expect(result).toHaveProperty('error');
  });
});
