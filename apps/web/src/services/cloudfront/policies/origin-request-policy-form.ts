import { errorsOfChanges } from '../../../utils/edited-form';
import type { OriginRequestPolicySettings } from '../cloudfront-types';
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
import { linesOf } from '../typed-text';
import { baseErrors, NONE_OPTION, type PolicyForm, withoutEmpty } from './policy-form';

export interface OriginRequestPolicyValues {
  name: string;
  description: string;
  headers: NameChoiceValues;
  queryStrings: NameChoiceValues;
  cookies: NameChoiceValues;
}

const WITH_CLOUDFRONT_HEADERS = 'allViewerAndWhitelistCloudFront';
const CLOUDFRONT_HEADER_PATTERN = /^CloudFront-/i;

export const ORIGIN_REQUEST_OPTIONS: Readonly<
  Record<'headers' | 'queryStrings' | 'cookies', readonly NameChoiceOption[]>
> = {
  headers: [
    NONE_OPTION,
    { value: 'allViewer', label: 'All viewer headers' },
    {
      value: WITH_CLOUDFRONT_HEADERS,
      label: 'All viewer headers and the following CloudFront headers',
      takesNames: true,
    },
    { value: 'whitelist', label: 'Include the following headers', takesNames: true },
    { value: 'allExcept', label: 'All viewer headers except', takesNames: true },
  ],
  queryStrings: [
    NONE_OPTION,
    { value: 'all', label: 'All' },
    { value: 'whitelist', label: 'Include the following query strings', takesNames: true },
    { value: 'allExcept', label: 'All query strings except', takesNames: true },
  ],
  cookies: [
    NONE_OPTION,
    { value: 'all', label: 'All' },
    { value: 'whitelist', label: 'Include the following cookies', takesNames: true },
    { value: 'allExcept', label: 'All cookies except', takesNames: true },
  ],
};

const NO_NAMES: NameChoiceValues = { behavior: NONE_OPTION.value, names: '' };

function headersError(headers: NameChoiceValues): string | undefined {
  const error = nameChoiceError(headers, ORIGIN_REQUEST_OPTIONS.headers, HEADERS_PART);
  if (error || headers.behavior !== WITH_CLOUDFRONT_HEADERS) return error;
  return linesOf(headers.names).every((name) => CLOUDFRONT_HEADER_PATTERN.test(name))
    ? undefined
    : 'Enter only headers of CloudFront, such as CloudFront-Viewer-Country.';
}

export const originRequestPolicyForm: PolicyForm<
  OriginRequestPolicySettings,
  OriginRequestPolicyValues
> = {
  newValues: {
    name: '',
    description: '',
    headers: NO_NAMES,
    queryStrings: NO_NAMES,
    cookies: NO_NAMES,
  },
  toValues: (settings) => ({
    ...settings,
    headers: toNameChoiceValues(settings.headers),
    queryStrings: toNameChoiceValues(settings.queryStrings),
    cookies: toNameChoiceValues(settings.cookies),
  }),
  toSettings: (values, stored) => ({
    ...values,
    name: values.name.trim(),
    headers: fromNameChoiceValues(values.headers, ORIGIN_REQUEST_OPTIONS.headers, stored?.headers),
    queryStrings: fromNameChoiceValues(
      values.queryStrings,
      ORIGIN_REQUEST_OPTIONS.queryStrings,
      stored?.queryStrings,
    ),
    cookies: fromNameChoiceValues(values.cookies, ORIGIN_REQUEST_OPTIONS.cookies, stored?.cookies),
  }),
  validate: (values, opened) =>
    errorsOfChanges(
      withoutEmpty({
        ...baseErrors(values),
        headers: headersError(values.headers),
        queryStrings: nameChoiceError(
          values.queryStrings,
          ORIGIN_REQUEST_OPTIONS.queryStrings,
          QUERY_STRINGS_PART,
        ),
        cookies: nameChoiceError(values.cookies, ORIGIN_REQUEST_OPTIONS.cookies, COOKIES_PART),
      }),
      values,
      opened,
    ),
  sectionsOf: (values) => [
    {
      title: 'Origin request settings',
      texts: {
        Headers: describeNameChoice(values.headers, ORIGIN_REQUEST_OPTIONS.headers),
        'Query strings': describeNameChoice(
          values.queryStrings,
          ORIGIN_REQUEST_OPTIONS.queryStrings,
        ),
        Cookies: describeNameChoice(values.cookies, ORIGIN_REQUEST_OPTIONS.cookies),
      },
    },
  ],
};
