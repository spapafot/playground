import { errorsOfChanges, reapplyFields } from '../../../utils/edited-form';
import type { CachePolicySettings } from '../cloudfront-types';
import {
  COOKIES_PART,
  describeNameChoice,
  fromNameChoiceValues,
  HEADERS_PART,
  nameChoiceError,
  type NameChoiceOption,
  type NameChoiceValues,
  QUERY_STRINGS_PART,
  toNameChoiceValues,
} from './name-choice';
import {
  baseErrors,
  NONE_OPTION,
  type PolicyErrors,
  type PolicyForm,
  type PolicySection,
  withoutEmpty,
  yesNo,
} from './policy-form';

export interface CachePolicyValues {
  name: string;
  description: string;
  minTtl: string;
  maxTtl: string;
  defaultTtl: string;
  headers: NameChoiceValues;
  queryStrings: NameChoiceValues;
  cookies: NameChoiceValues;
  supportsGzip: boolean;
  supportsBrotli: boolean;
}

export const CACHE_KEY_OPTIONS: Readonly<
  Record<'headers' | 'queryStrings' | 'cookies', readonly NameChoiceOption[]>
> = {
  headers: [
    NONE_OPTION,
    { value: 'whitelist', label: 'Include the following headers', takesNames: true },
  ],
  queryStrings: [
    NONE_OPTION,
    { value: 'all', label: 'All' },
    { value: 'whitelist', label: 'Include specified query strings', takesNames: true },
    { value: 'allExcept', label: 'Include all query strings except', takesNames: true },
  ],
  cookies: [
    NONE_OPTION,
    { value: 'all', label: 'All' },
    { value: 'whitelist', label: 'Include specified cookies', takesNames: true },
    { value: 'allExcept', label: 'Include all cookies except', takesNames: true },
  ],
};

const NO_NAMES: NameChoiceValues = { behavior: NONE_OPTION.value, names: '' };
const TTL_FIELDS = ['minTtl', 'maxTtl', 'defaultTtl'] as const;

function ttlErrors(values: CachePolicyValues): PolicyErrors {
  const errors: PolicyErrors = {};
  for (const field of TTL_FIELDS) {
    if (!/^\d+$/.test(values[field].trim())) errors[field] = 'Enter a whole number of seconds.';
  }
  if (Object.keys(errors).length > 0) return errors;
  const [min, max, usual] = [
    Number(values.minTtl),
    Number(values.maxTtl),
    Number(values.defaultTtl),
  ];
  if (min > max) return { maxTtl: "The maximum TTL can't be less than the minimum TTL." };
  return usual < min || usual > max
    ? { defaultTtl: 'Enter a value from the minimum to the maximum TTL.' }
    : {};
}

export const cachePolicyForm: PolicyForm<CachePolicySettings, CachePolicyValues> = {
  /** What the console preselects. */
  newValues: {
    name: '',
    description: '',
    minTtl: '1',
    maxTtl: '31536000',
    defaultTtl: '86400',
    headers: NO_NAMES,
    queryStrings: NO_NAMES,
    cookies: NO_NAMES,
    supportsGzip: true,
    supportsBrotli: true,
  },
  toValues: (settings) => ({
    ...settings,
    minTtl: String(settings.minTtl),
    maxTtl: String(settings.maxTtl),
    defaultTtl: String(settings.defaultTtl),
    headers: toNameChoiceValues(settings.headers),
    queryStrings: toNameChoiceValues(settings.queryStrings),
    cookies: toNameChoiceValues(settings.cookies),
  }),
  toSettings: (values) => ({
    ...values,
    name: values.name.trim(),
    minTtl: Number(values.minTtl),
    maxTtl: Number(values.maxTtl),
    defaultTtl: Number(values.defaultTtl),
    headers: fromNameChoiceValues(values.headers, CACHE_KEY_OPTIONS.headers),
    queryStrings: fromNameChoiceValues(values.queryStrings, CACHE_KEY_OPTIONS.queryStrings),
    cookies: fromNameChoiceValues(values.cookies, CACHE_KEY_OPTIONS.cookies),
  }),
  validate: (values, opened) => {
    const errors = withoutEmpty({
      ...baseErrors(values),
      ...ttlErrors(values),
      headers: nameChoiceError(values.headers, CACHE_KEY_OPTIONS.headers, HEADERS_PART),
      queryStrings: nameChoiceError(
        values.queryStrings,
        CACHE_KEY_OPTIONS.queryStrings,
        QUERY_STRINGS_PART,
      ),
      cookies: nameChoiceError(values.cookies, CACHE_KEY_OPTIONS.cookies, COOKIES_PART),
    });
    return errorsOfChanges(errors, values, opened, {
      minTtl: TTL_FIELDS,
      maxTtl: TTL_FIELDS,
      defaultTtl: TTL_FIELDS,
    });
  },
  sectionsOf: (values): PolicySection[] => [
    {
      title: 'TTL settings',
      texts: {
        'Minimum TTL': `${values.minTtl} seconds`,
        'Maximum TTL': `${values.maxTtl} seconds`,
        'Default TTL': `${values.defaultTtl} seconds`,
      },
    },
    {
      title: 'Cache key settings',
      texts: {
        Headers: describeNameChoice(values.headers, CACHE_KEY_OPTIONS.headers),
        'Query strings': describeNameChoice(values.queryStrings, CACHE_KEY_OPTIONS.queryStrings),
        Cookies: describeNameChoice(values.cookies, CACHE_KEY_OPTIONS.cookies),
      },
    },
    {
      title: 'Compression support',
      texts: { Gzip: yesNo(values.supportsGzip), Brotli: yesNo(values.supportsBrotli) },
    },
  ],
  // The three TTLs depend on each other, as the API groups them too
  reapply: (opened, current, reopened) =>
    reapplyFields(opened, current, reopened, [[...TTL_FIELDS]]),
};
