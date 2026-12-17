import { describe, expect, it } from 'vitest';

import {
  buildOneTimeExpression,
  isoToZoned,
  listTimeZones,
  parseOneTimeExpression,
  zonedToIso,
} from './time-zones';

describe('zonedToIso', () => {
  it.each([
    ['UTC', '2026-07-01', '2026-07-01T08:30:00.000Z'],
    ['Europe/Athens', '2026-07-01', '2026-07-01T05:30:00.000Z'],
    ['Europe/Athens', '2026-12-01', '2026-12-01T06:30:00.000Z'],
    ['America/New_York', '2026-12-01', '2026-12-01T13:30:00.000Z'],
  ])('should read 08:30 in %s on %s as %s', (timeZone, date, expected) => {
    expect(zonedToIso({ date, time: '08:30' }, timeZone)).toBe(expected);
  });

  it('should use the new offset right after the clocks change', () => {
    // Athens moves from UTC+2 to UTC+3 at 03:00 on 29 March 2026
    expect(zonedToIso({ date: '2026-03-29', time: '04:30:00' }, 'Europe/Athens')).toBe(
      '2026-03-29T01:30:00.000Z',
    );
  });
});

describe('isoToZoned', () => {
  it('should show the clock of the zone', () => {
    expect(isoToZoned('2026-12-31T23:00:00.000Z', 'Europe/Athens')).toEqual({
      date: '2027-01-01',
      time: '01:00:00',
    });
  });

  it('should leave the fields empty without a date', () => {
    expect(isoToZoned(null, 'UTC')).toEqual({ date: '', time: '' });
  });
});

describe('one-time expressions', () => {
  it('should read back what it builds', () => {
    const expression = buildOneTimeExpression({ date: '2026-12-20', time: '08:30' });

    expect(expression).toBe('at(2026-12-20T08:30:00)');
    expect(parseOneTimeExpression(expression)).toEqual({ date: '2026-12-20', time: '08:30:00' });
  });

  it('should not read a rate as a date', () => {
    expect(parseOneTimeExpression('rate(5 minutes)')).toBeNull();
  });
});

describe('listTimeZones', () => {
  it('should put UTC first, once', () => {
    const zones = listTimeZones();

    expect(zones[0]).toBe('UTC');
    expect(zones.filter((zone) => zone === 'UTC')).toHaveLength(1);
    expect(zones).toContain('Europe/Athens');
  });
});
