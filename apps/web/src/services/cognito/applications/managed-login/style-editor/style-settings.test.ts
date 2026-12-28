import { describe, expect, it } from 'vitest';

import { createStyleDetail } from '../../applications-test-data';
import {
  changedSettings,
  fromColorParts,
  pathForMode,
  readSetting,
  toColorParts,
  toCssColor,
  toStoredColor,
} from './style-settings';

const { settings } = createStyleDetail();
const COLOR_PATH = 'components.pageBackground.$mode.color';

describe('readSetting', () => {
  it('should read the value of each mode', () => {
    expect(readSetting(settings, pathForMode(COLOR_PATH, 'light'))).toBe('ffffffff');
    expect(readSetting(settings, pathForMode(COLOR_PATH, 'dark'))).toBe('0f1b2aff');
  });

  it.each([
    ['the style does not have', 'components.alert.borderRadius'],
    ['is a group of settings', 'components.pageBackground'],
    ['stands below a value', 'componentClasses.buttons.borderRadius.top'],
  ])('should answer undefined for a path that %s', (_case, path) => {
    expect(readSetting(settings, path)).toBeUndefined();
  });
});

describe('toStoredColor', () => {
  it.each([
    ['#0972D3', '0972d3ff'],
    ['0972d3', '0972d3ff'],
    [' #0972d380 ', '0972d380'],
    ['#097', undefined],
    ['red', undefined],
    ['', undefined],
  ])('should turn "%s" into %s', (text, expected) => {
    expect(toStoredColor(text)).toBe(expected);
  });
});

describe('toCssColor', () => {
  it.each([
    ['0972d3ff', '#0972d3'],
    ['0972d380', '#0972d380'],
    ['red', undefined],
  ])('should turn "%s" into %s', (stored, expected) => {
    expect(toCssColor(stored)).toBe(expected);
  });
});

describe('toColorParts', () => {
  it.each([
    ['0972d3ff', { hex: '0972D3', opacity: 100 }],
    ['0972d380', { hex: '0972D3', opacity: 50 }],
    ['0972d300', { hex: '0972D3', opacity: 0 }],
    ['red', undefined],
  ])('should turn "%s" into %o', (stored, expected) => {
    expect(toColorParts(stored)).toEqual(expected);
  });
});

describe('fromColorParts', () => {
  it.each([
    ['0972D3', 100, '0972d3ff'],
    ['#0972d3', 50, '0972d380'],
    ['0972D3', 1, '0972d303'],
    ['#0972d340', 100, '0972d340'],
    ['0972d', 50, undefined],
  ])('should join "%s" and %i percent to %s', (hex, opacity, expected) => {
    expect(fromColorParts(hex, opacity)).toBe(expected);
  });
});

describe('changedSettings', () => {
  it('should build a document of the changed settings only', () => {
    const changes = changedSettings(settings, {
      'componentClasses.buttons.borderRadius': 20,
      'components.pageBackground.lightMode.color': '000000ff',
      'components.pageBackground.image.enabled': true,
      'components.favicon.enabledTypes': ['ICO', 'SVG'],
    });

    expect(changes).toEqual({
      componentClasses: { buttons: { borderRadius: 20 } },
      components: { pageBackground: { lightMode: { color: '000000ff' } } },
    });
  });

  it('should answer undefined when every edit was taken back', () => {
    expect(
      changedSettings(settings, { 'componentClasses.buttons.borderRadius': 8 }),
    ).toBeUndefined();
  });
});
