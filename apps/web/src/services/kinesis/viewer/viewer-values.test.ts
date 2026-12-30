import { describe, expect, it } from 'vitest';

import { decodeRecord, recordJson } from './record-data';
import { EMPTY_POSITION, findPositionError, toReadPosition } from './starting-position';

function base64(bytes: readonly number[]): string {
  return btoa(String.fromCharCode(...bytes));
}

function base64OfText(text: string): string {
  return base64([...new TextEncoder().encode(text)]);
}

describe('decodeRecord', () => {
  it('should read text of any language', () => {
    expect(decodeRecord(base64OfText('Καλημέρα ☕'))).toEqual({
      text: 'Καλημέρα ☕',
      isBinary: false,
    });
  });

  it.each([
    ['bytes that are not UTF-8', [0xff, 0xfe, 0x01]],
    ['control characters', [0x00, 0x01, 0x02]],
  ])('should keep %s as base64', (_name, bytes) => {
    expect(decodeRecord(base64(bytes))).toEqual({ text: base64(bytes), isBinary: true });
  });

  it('should indent JSON without changing its numbers, and find none in other text', () => {
    const json = recordJson(decodeRecord(base64OfText('{"id":12345678901234567890}')));

    expect(json).toBe('{\n  "id": 12345678901234567890\n}');
    expect(recordJson(decodeRecord(base64OfText('plain text')))).toBeNull();
    expect(recordJson(decodeRecord(''))).toBeNull();
  });
});

describe('the starting position', () => {
  const draft = { ...EMPTY_POSITION, shardId: 'shardId-000000000000' };

  it('should ask for the value that the position needs', () => {
    expect(findPositionError(draft)).toBeUndefined();
    expect(findPositionError({ ...draft, position: 'AT_SEQUENCE_NUMBER' })).toMatch(/digits/);
    expect(findPositionError({ ...draft, position: 'AT_TIMESTAMP' })).toMatch(/date and a time/);
  });

  it('should send a local time as an instant', () => {
    const timestamp = { date: '2026-12-01', time: '09:30' };

    expect(toReadPosition({ ...draft, position: 'AT_TIMESTAMP', timestamp })).toEqual({
      shardId: draft.shardId,
      startingPosition: 'AT_TIMESTAMP',
      timestamp: new Date(2026, 11, 1, 9, 30).toISOString(),
    });
  });
});
