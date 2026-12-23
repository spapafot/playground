import { describe, expect, it } from 'vitest';
import { changedValues, orUnchanged, UNCHANGED } from './changed-values';

interface Settings {
  description: string | null;
  isOn: boolean;
  log: { group: string } | null;
}

const OPENED: Settings = { description: null, isOn: true, log: { group: 'vpn' } };

describe('changedValues', () => {
  it('should return the settings that differ, compared by their content', () => {
    const next: Settings = { description: 'Office', isOn: true, log: { group: 'vpn' } };

    expect(changedValues(OPENED, next)).toEqual({ description: 'Office' });
  });

  it('should return a setting that the user cleared or turned off', () => {
    const next: Settings = { ...OPENED, isOn: false, log: null };

    expect(changedValues(OPENED, next)).toEqual({
      isOn: false,
      log: null,
    });
  });
});

describe('orUnchanged', () => {
  it('should tell a form that nothing changed', () => {
    expect(orUnchanged(changedValues(OPENED, { ...OPENED }))).toBe(UNCHANGED);
    expect(orUnchanged({ insideCidr: undefined })).toBe(UNCHANGED);
    expect(orUnchanged({ isOn: false })).toEqual({ isOn: false });
  });
});
