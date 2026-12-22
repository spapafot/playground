import { describe, expect, it } from 'vitest';

import { toCloudscapeLocale } from './date-locale';

describe('toCloudscapeLocale', () => {
  it.each(['en', 'en-US', 'el-GR'])('should keep %s, which Cloudscape accepts', (locale) => {
    expect(toCloudscapeLocale(locale)).toBe(locale);
  });

  it.each([
    ['en-150', 'en-GB'],
    ['en-001', 'en-GB'],
    ['es-419', 'es-ES'],
    ['zh-Hans-CN', 'zh-CN'],
    ['de-DE-u-co-phonebk', 'de-DE'],
    ['fil-PH', 'en-US'],
  ])('should turn %s into %s, a language and a country', (browserLocale, expected) => {
    expect(toCloudscapeLocale(browserLocale)).toBe(expected);
  });
});
