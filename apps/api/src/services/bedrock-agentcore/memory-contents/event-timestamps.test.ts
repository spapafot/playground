import { describe, expect, it } from 'vitest';
import { withoutNanoseconds } from './event-timestamps.js';

describe('withoutNanoseconds', () => {
  it('should keep the milliseconds of an event time and drop the rest', () => {
    const body =
      '{"events":[{"eventTimestamp":1798193539.345678901},{"eventTimestamp" : 1798193540}]}';
    expect(withoutNanoseconds(body)).toBe(
      '{"events":[{"eventTimestamp":1798193539.345},{"eventTimestamp" : 1798193540}]}',
    );
  });

  it('should leave other numbers alone', () => {
    const body = '{"blob":{"price":1.123456789},"createdAt":1798193539.345678901}';
    expect(withoutNanoseconds(body)).toBe(body);
  });
});
