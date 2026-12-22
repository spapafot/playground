const CLOUDSCAPE_LOCALE = /^[a-z]{2}(-[A-Z]{2})?$/;
const LANGUAGE_AND_REGION = /^[a-z]{2}-[A-Z]{2}$/;
const DEFAULT_LOCALE = 'en-US';
/** English outside the US writes dates as British English does. */
const INTERNATIONAL_ENGLISH_LOCALE = 'en-GB';

/**
 * The nearest locale that Cloudscape's date components accept: "aa" or "aa-BB". Browsers also
 * report others, such as "en-150" (English in Europe) or "zh-Hans-CN". A language alone is no
 * answer for those: Cloudscape completes it with the browser's own locale and rejects the result.
 */
export function toCloudscapeLocale(browserLocale: string): string {
  if (CLOUDSCAPE_LOCALE.test(browserLocale)) return browserLocale;
  const { language, region } = new Intl.Locale(browserLocale);
  const languageAndRegion = `${language}-${region}`;
  if (LANGUAGE_AND_REGION.test(languageAndRegion)) return languageAndRegion;
  if (language === 'en') return INTERNATIONAL_ENGLISH_LOCALE;
  const likelyLocale = `${language}-${new Intl.Locale(language).maximize().region}`;
  return LANGUAGE_AND_REGION.test(likelyLocale) ? likelyLocale : DEFAULT_LOCALE;
}

/** Pass it as `locale` to every Cloudscape DatePicker, DateRangePicker and Calendar. */
export const DATE_LOCALE = toCloudscapeLocale(new Intl.DateTimeFormat().resolvedOptions().locale);
