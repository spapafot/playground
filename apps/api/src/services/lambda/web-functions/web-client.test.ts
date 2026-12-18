import { describe, expect, it } from 'vitest';
import { toIsoTimestamps } from './web-client.js';

describe('toIsoTimestamps', () => {
  it('should rewrite epoch seconds as ISO text and leave other numbers alone', () => {
    const json = '{"createdAt": 1766043714.325,"updatedAt":1766043715,"weight":100}';

    expect(JSON.parse(toIsoTimestamps(json))).toEqual({
      createdAt: '2025-12-18T07:41:54.325Z',
      updatedAt: '2025-12-18T07:41:55.000Z',
      weight: 100,
    });
  });

  it('should keep timestamps that are already text', () => {
    const json = '{"createdAt":"2026-12-18T07:41:54.325Z"}';

    expect(toIsoTimestamps(json)).toBe(json);
  });
});
