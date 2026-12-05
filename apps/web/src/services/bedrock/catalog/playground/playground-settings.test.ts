import { describe, expect, it } from 'vitest';

import {
  DEFAULT_PLAYGROUND_SETTINGS,
  hasSettingsErrors,
  sliderValue,
  toInferenceSettings,
  validatePlaygroundSettings,
} from './playground-settings';

describe('validatePlaygroundSettings', () => {
  it('should accept the defaults', () => {
    // Act
    const errors = validatePlaygroundSettings(DEFAULT_PLAYGROUND_SETTINGS);

    // Assert
    expect(hasSettingsErrors(errors)).toBe(false);
  });

  it.each([
    ['temperature', '1.1'],
    ['temperature', ''],
    ['topP', '-0.1'],
    ['topP', 'abc'],
  ] as const)('should refuse %s "%s"', (field, value) => {
    // Act
    const errors = validatePlaygroundSettings({ ...DEFAULT_PLAYGROUND_SETTINGS, [field]: value });

    // Assert
    expect(errors[field]).toBe('Enter a number from 0 to 1.');
  });

  it.each(['0', '2.5', ''])('should refuse a maximum length of "%s"', (maxTokens) => {
    // Act
    const errors = validatePlaygroundSettings({ ...DEFAULT_PLAYGROUND_SETTINGS, maxTokens });

    // Assert
    expect(errors.maxTokens).toBe('Enter a whole number of at least 1.');
  });
});

describe('toInferenceSettings', () => {
  it('should turn the typed values into numbers', () => {
    // Act
    const settings = toInferenceSettings({
      ...DEFAULT_PLAYGROUND_SETTINGS,
      temperature: '0',
      topP: '1',
      maxTokens: '512',
      stopSequences: ['END'],
    });

    // Assert
    expect(settings).toEqual({ temperature: 0, topP: 1, maxTokens: 512, stopSequences: ['END'] });
  });
});

describe('sliderValue', () => {
  it.each([
    ['0.4', 0.4],
    ['7', 1],
    ['-2', 0],
    ['', 0],
  ])('should show "%s" as %s', (text, expected) => {
    // Act
    const value = sliderValue(text);

    // Assert
    expect(value).toBe(expected);
  });
});
