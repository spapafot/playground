import { isSameValue } from '../../../utils/changed-fields';
import type { FieldTexts } from '../../../utils/edited-form';
import type {
  CorsSettings,
  PolicyHeader,
  ResponseHeadersPolicySettings,
} from '../cloudfront-types';
import { headerNameErrors } from '../header-names';
import {
  HEADER_VALUE_ERROR,
  isHeaderValue,
  joinLines,
  responseHeaderProblem,
} from '../header-values';
import { linesOf, typedNames, typedText } from '../typed-text';
import { baseErrors, type PolicyErrors, type PolicyForm, withoutEmpty, yesNo } from './policy-form';

export type ListChoice = 'none' | 'all' | 'some';

export interface CorsValues {
  isOn: boolean;
  /** "none" is not possible here. */
  origins: ListChoice;
  /** One in each line, as the lists of headers below. */
  originNames: string;
  headers: ListChoice;
  headerNames: string;
  methods: ListChoice;
  methodNames: string[];
  exposed: ListChoice;
  exposedNames: string;
  maxAge: string;
  allowsCredentials: boolean;
  overridesOrigin: boolean;
}

/** "X-XSS-Protection" has these four values. */
export type XssMode = 'disabled' | 'enabled' | 'block' | 'report';

export interface ResponseHeadersPolicyValues {
  name: string;
  description: string;
  cors: CorsValues;
  strictTransportSecurity: {
    isOn: boolean;
    maxAge: string;
    includesSubdomains: boolean;
    isPreloaded: boolean;
    overridesOrigin: boolean;
  };
  contentTypeOptions: { isOn: boolean; overridesOrigin: boolean };
  frameOptions: { isOn: boolean; option: string; overridesOrigin: boolean };
  xssProtection: {
    isOn: boolean;
    mode: XssMode;
    /** As it is stored, also in a mode that doesn't need it. */
    blocks: boolean;
    reportUri: string;
    overridesOrigin: boolean;
  };
  referrerPolicy: { isOn: boolean; policy: string; overridesOrigin: boolean };
  contentSecurityPolicy: { isOn: boolean; policy: string; overridesOrigin: boolean };
  customHeaders: PolicyHeader[];
  /** One in each line. */
  removedHeaders: string;
  serverTiming: { isOn: boolean; samplingRate: string };
}

export const CORS_METHODS = ['GET', 'HEAD', 'OPTIONS', 'PUT', 'POST', 'PATCH', 'DELETE'];
export const FRAME_OPTIONS = ['DENY', 'SAMEORIGIN'];
export const REFERRER_POLICIES = [
  'no-referrer',
  'no-referrer-when-downgrade',
  'origin',
  'origin-when-cross-origin',
  'same-origin',
  'strict-origin',
  'strict-origin-when-cross-origin',
  'unsafe-url',
];
export const XSS_MODE_LABELS: Readonly<Record<XssMode, string>> = {
  disabled: 'Disabled',
  enabled: 'Enabled',
  block: 'Enabled, mode=block',
  report: 'Enabled, with a report URI',
};
export const CORS_LABELS = {
  origins: 'Access-Control-Allow-Origin',
  headers: 'Access-Control-Allow-Headers',
  methods: 'Access-Control-Allow-Methods',
  exposed: 'Access-Control-Expose-Headers',
  maxAge: 'Access-Control-Max-Age',
  credentials: 'Access-Control-Allow-Credentials',
};

const ALL = '*';
const ALL_METHODS = 'ALL';
const MAX_RATE = 100;
const RATE_PATTERN = /^\d{1,3}(?:\.\d{1,4})?$/;
const ORIGIN_PATTERN = /^(?:https?:\/\/)?[A-Za-z0-9*._-]+(?::[\d*]+)?$/;
const SECONDS_PATTERN = /^\d+$/;
/** CloudFront reads these numbers of seconds as an integer of 32 bits. */
const MAX_SECONDS = 2_147_483_647;
const SECONDS_ERROR = `Enter a whole number of seconds up to ${MAX_SECONDS}.`;
export const MAX_CUSTOM_HEADERS = 10;
/** CloudFront refuses a policy that removes one of these. */
const FIXED_HEADERS_PATTERN =
  /^(?:connection|content-encoding|content-length|expect|host|keep-alive|proxy-(?:authenticate|authorization|connection)|trailer|transfer-encoding|upgrade|via|warning|x-accel-(?:buffering|charset|limit-rate|redirect)|x-amz-cf-.*|x-amzn-(?:auth|cf-billing|cf-id|cf-xff|errortype|fle-profile|header-count|header-order|lambda-integration-tag|requestid)|x-edge-.*|x-forwarded-proto|x-real-ip)$/i;

const NEW_CORS: CorsValues = {
  isOn: false,
  origins: 'all',
  originNames: '',
  headers: 'all',
  headerNames: '',
  methods: 'all',
  methodNames: [],
  exposed: 'none',
  exposedNames: '',
  maxAge: '600',
  allowsCredentials: false,
  overridesOrigin: true,
};

const NEW_VALUES: ResponseHeadersPolicyValues = {
  name: '',
  description: '',
  cors: NEW_CORS,
  strictTransportSecurity: {
    isOn: false,
    maxAge: '31536000',
    includesSubdomains: false,
    isPreloaded: false,
    overridesOrigin: true,
  },
  contentTypeOptions: { isOn: false, overridesOrigin: true },
  frameOptions: { isOn: false, option: 'SAMEORIGIN', overridesOrigin: true },
  xssProtection: {
    isOn: false,
    mode: 'block',
    blocks: true,
    reportUri: '',
    overridesOrigin: true,
  },
  referrerPolicy: {
    isOn: false,
    policy: 'strict-origin-when-cross-origin',
    overridesOrigin: true,
  },
  contentSecurityPolicy: { isOn: false, policy: '', overridesOrigin: true },
  customHeaders: [],
  removedHeaders: '',
  serverTiming: { isOn: false, samplingRate: '100' },
};

function choiceOf(names: readonly string[], all: string): ListChoice {
  if (names.includes(all)) return 'all';
  return names.length > 0 ? 'some' : 'none';
}

function linesUnlessAll(names: readonly string[]): string {
  return names.includes(ALL) ? '' : names.join('\n');
}

function toCorsValues(cors: CorsSettings | null): CorsValues {
  if (!cors) return NEW_CORS;
  return {
    isOn: true,
    origins: choiceOf(cors.allowedOrigins, ALL),
    originNames: linesUnlessAll(cors.allowedOrigins),
    headers: choiceOf(cors.allowedHeaders, ALL),
    headerNames: linesUnlessAll(cors.allowedHeaders),
    methods: choiceOf(cors.allowedMethods, ALL_METHODS),
    methodNames: cors.allowedMethods.filter((method) => method !== ALL_METHODS),
    exposed: choiceOf(cors.exposedHeaders, ALL),
    exposedNames: linesUnlessAll(cors.exposedHeaders),
    maxAge: cors.maxAge === null ? '' : String(cors.maxAge),
    allowsCredentials: cors.allowsCredentials,
    overridesOrigin: cors.overridesOrigin,
  };
}

function namesOf(choice: ListChoice, names: readonly string[], all: string): string[] {
  if (choice === 'all') return [all];
  return choice === 'some' ? [...names] : [];
}

function fromCorsValues(cors: CorsValues, stored: CorsSettings | null): CorsSettings | null {
  if (!cors.isOn) return null;
  const originNames = typedNames(cors.originNames, stored?.allowedOrigins);
  const headerNames = typedNames(cors.headerNames, stored?.allowedHeaders);
  const exposedNames = typedNames(cors.exposedNames, stored?.exposedHeaders);
  return {
    allowedOrigins: namesOf(cors.origins, originNames, ALL),
    allowedHeaders: namesOf(cors.headers, headerNames, ALL),
    allowedMethods: namesOf(cors.methods, cors.methodNames, ALL_METHODS),
    exposedHeaders: namesOf(cors.exposed, exposedNames, ALL),
    maxAge: cors.maxAge.trim() ? Number(cors.maxAge) : null,
    allowsCredentials: cors.allowsCredentials,
    overridesOrigin: cors.overridesOrigin,
  };
}

function xssModeOf({
  isEnabled,
  blocks,
  reportUri,
}: NonNullable<ResponseHeadersPolicySettings['xssProtection']>): XssMode {
  if (!isEnabled) return 'disabled';
  if (blocks) return 'block';
  return reportUri ? 'report' : 'enabled';
}

function toValues(settings: ResponseHeadersPolicySettings): ResponseHeadersPolicyValues {
  const {
    strictTransportSecurity: transport,
    contentTypeOptions: contentType,
    frameOptions: frame,
    xssProtection: xss,
    referrerPolicy: referrer,
    contentSecurityPolicy: content,
    serverTiming,
  } = settings;
  return {
    name: settings.name,
    description: settings.description,
    cors: toCorsValues(settings.cors),
    strictTransportSecurity: transport
      ? { ...transport, isOn: true, maxAge: String(transport.maxAge) }
      : NEW_VALUES.strictTransportSecurity,
    contentTypeOptions: contentType
      ? { ...contentType, isOn: true }
      : NEW_VALUES.contentTypeOptions,
    frameOptions: frame ? { ...frame, isOn: true } : NEW_VALUES.frameOptions,
    xssProtection: xss
      ? {
          isOn: true,
          mode: xssModeOf(xss),
          blocks: xss.blocks,
          reportUri: xss.reportUri ?? '',
          overridesOrigin: xss.overridesOrigin,
        }
      : NEW_VALUES.xssProtection,
    referrerPolicy: referrer ? { ...referrer, isOn: true } : NEW_VALUES.referrerPolicy,
    contentSecurityPolicy: content ? { ...content, isOn: true } : NEW_VALUES.contentSecurityPolicy,
    customHeaders: settings.customHeaders,
    removedHeaders: settings.removedHeaders.join('\n'),
    serverTiming: {
      isOn: serverTiming.isEnabled,
      // CloudFront sends the header with every answer when there is no rate
      samplingRate: String(serverTiming.samplingRate ?? MAX_RATE),
    },
  };
}

/** A header can't have line breaks. A stored policy with one stays until the user changes it. */
function typedContentPolicy(policy: string, stored: string | undefined): string {
  return policy === stored ? policy : joinLines(policy);
}

function toSettings(
  values: ResponseHeadersPolicyValues,
  stored: ResponseHeadersPolicySettings | undefined,
): ResponseHeadersPolicySettings {
  const {
    strictTransportSecurity: transport,
    contentTypeOptions: contentType,
    frameOptions: frame,
    xssProtection: xss,
    referrerPolicy: referrer,
    contentSecurityPolicy: content,
    serverTiming,
  } = values;
  const storedNames = stored?.customHeaders.map(({ name }) => name) ?? [];
  return {
    name: values.name.trim(),
    description: values.description,
    cors: fromCorsValues(values.cors, stored?.cors ?? null),
    strictTransportSecurity: transport.isOn
      ? {
          maxAge: Number(transport.maxAge),
          includesSubdomains: transport.includesSubdomains,
          isPreloaded: transport.isPreloaded,
          overridesOrigin: transport.overridesOrigin,
        }
      : null,
    contentTypeOptions: contentType.isOn ? { overridesOrigin: contentType.overridesOrigin } : null,
    frameOptions: frame.isOn
      ? { option: frame.option, overridesOrigin: frame.overridesOrigin }
      : null,
    xssProtection: xss.isOn
      ? {
          isEnabled: xss.mode !== 'disabled',
          blocks: xss.blocks,
          reportUri: typedText(xss.reportUri, stored?.xssProtection?.reportUri) || null,
          overridesOrigin: xss.overridesOrigin,
        }
      : null,
    referrerPolicy: referrer.isOn
      ? { policy: referrer.policy, overridesOrigin: referrer.overridesOrigin }
      : null,
    contentSecurityPolicy: content.isOn
      ? {
          policy: typedContentPolicy(content.policy, stored?.contentSecurityPolicy?.policy),
          overridesOrigin: content.overridesOrigin,
        }
      : null,
    customHeaders: values.customHeaders.map((header) => ({
      ...header,
      name: typedText(header.name, ...storedNames),
    })),
    removedHeaders: typedNames(values.removedHeaders, stored?.removedHeaders),
    serverTiming: {
      isEnabled: serverTiming.isOn,
      samplingRate: serverTiming.isOn ? Number(serverTiming.samplingRate) : null,
    },
  };
}

/** What another choice of the field "Protection" writes. The values that it hides are cleared. */
export function changeXssMode(
  xss: ResponseHeadersPolicyValues['xssProtection'],
  mode: XssMode,
): ResponseHeadersPolicyValues['xssProtection'] {
  return {
    ...xss,
    mode,
    blocks: mode === 'block',
    reportUri: mode === 'report' ? xss.reportUri : '',
  };
}

function headerLinesError(text: string): string | undefined {
  const names = linesOf(text);
  if (names.length === 0) return 'Enter at least one header.';
  return Object.values(headerNameErrors(names))[0];
}

function secondsError(text: string): string | undefined {
  const seconds = text.trim();
  return SECONDS_PATTERN.test(seconds) && Number(seconds) <= MAX_SECONDS
    ? undefined
    : SECONDS_ERROR;
}

function originNamesError({ origins, originNames }: CorsValues): string | undefined {
  if (origins === 'all') return undefined;
  const names = linesOf(originNames);
  if (names.length === 0) return 'Enter at least one origin.';
  return names.every((name) => ORIGIN_PATTERN.test(name))
    ? undefined
    : 'Enter origins such as https://www.example.com, without a path.';
}

function removedHeadersError(text: string): string | undefined {
  const names = linesOf(text);
  const fixed = names.find((name) => FIXED_HEADERS_PATTERN.test(name));
  if (fixed) return `CloudFront doesn't let a policy remove ${fixed}.`;
  return names.length > 0 ? headerLinesError(text) : undefined;
}

/** Errors and warnings of custom headers have the position in their name. */
export function customHeaderErrorName(index: number): string {
  return `customHeader${index}`;
}

export function customHeaderValueName(index: number): string {
  return `customHeaderValue${index}`;
}

function customHeaderErrors(
  headers: readonly PolicyHeader[],
  stored: readonly PolicyHeader[] = [],
): PolicyErrors {
  const nameErrors = headerNameErrors(
    headers.map(({ name }) => name),
    stored.map(({ name }) => name),
  );
  const storedValues = stored.map(({ value }) => value);
  return Object.fromEntries(
    headers.flatMap(({ value }, index) => [
      [customHeaderErrorName(index), nameErrors[index]],
      [
        customHeaderValueName(index),
        isHeaderValue(value) || storedValues.includes(value) ? undefined : HEADER_VALUE_ERROR,
      ],
    ]),
  );
}

function reportUriError({ isOn, mode, reportUri }: ResponseHeadersPolicyValues['xssProtection']) {
  if (!isOn || mode !== 'report') return undefined;
  if (!reportUri.trim()) return 'Enter the URI that gets the reports.';
  return isHeaderValue(reportUri) ? undefined : HEADER_VALUE_ERROR;
}

function contentPolicyError({
  isOn,
  policy,
}: ResponseHeadersPolicyValues['contentSecurityPolicy']): string | undefined {
  if (!isOn) return undefined;
  if (!policy.trim()) return 'Enter a policy.';
  return isHeaderValue(joinLines(policy)) ? undefined : HEADER_VALUE_ERROR;
}

/**
 * What each error is about. A header of the form is one value with several fields, and a stored
 * one that the form would refuse must not block a change of another field.
 */
const ERROR_SOURCES: Readonly<Record<string, (values: ResponseHeadersPolicyValues) => unknown>> = {
  name: ({ name }) => name,
  description: ({ description }) => description,
  originNames: ({ cors }) => [cors.isOn, cors.origins, cors.originNames],
  headerNames: ({ cors }) => [cors.isOn, cors.headers, cors.headerNames],
  methodNames: ({ cors }) => [cors.isOn, cors.methods, cors.methodNames],
  exposedNames: ({ cors }) => [cors.isOn, cors.exposed, cors.exposedNames],
  corsMaxAge: ({ cors }) => [cors.isOn, cors.maxAge],
  transportMaxAge: ({ strictTransportSecurity: { isOn, maxAge } }) => [isOn, maxAge],
  reportUri: ({ xssProtection: { isOn, mode, reportUri } }) => [isOn, mode, reportUri],
  contentPolicy: ({ contentSecurityPolicy: { isOn, policy } }) => [isOn, policy],
  removedHeaders: ({ removedHeaders }) => removedHeaders,
  samplingRate: ({ serverTiming }) => serverTiming,
};

function validate(
  values: ResponseHeadersPolicyValues,
  opened: ResponseHeadersPolicyValues | undefined,
): PolicyErrors {
  const { cors, strictTransportSecurity: transport, serverTiming } = values;
  const rate = serverTiming.samplingRate.trim();
  const errors: PolicyErrors = {
    ...baseErrors(values),
    ...(cors.isOn && {
      originNames: originNamesError(cors),
      headerNames: cors.headers === 'some' ? headerLinesError(cors.headerNames) : undefined,
      methodNames:
        cors.methods === 'some' && cors.methodNames.length === 0 ? 'Choose a method.' : undefined,
      exposedNames: cors.exposed === 'some' ? headerLinesError(cors.exposedNames) : undefined,
      corsMaxAge: cors.maxAge.trim() ? secondsError(cors.maxAge) : undefined,
    }),
    transportMaxAge: transport.isOn ? secondsError(transport.maxAge) : undefined,
    reportUri: reportUriError(values.xssProtection),
    contentPolicy: contentPolicyError(values.contentSecurityPolicy),
    removedHeaders: removedHeadersError(values.removedHeaders),
    samplingRate:
      serverTiming.isOn && (!RATE_PATTERN.test(rate) || Number(rate) > MAX_RATE)
        ? `Enter a number from 0 to ${MAX_RATE} with up to four decimal places.`
        : undefined,
  };
  const ofChanges = Object.entries(errors).filter(([name]) => {
    const sourceOf = ERROR_SOURCES[name];
    return !opened || !sourceOf || !isSameValue(sourceOf(values), sourceOf(opened));
  });
  return withoutEmpty({
    ...Object.fromEntries(ofChanges),
    ...customHeaderErrors(values.customHeaders, opened?.customHeaders),
  });
}

/**
 * What stored values do that the form would refuse today, by the names of the errors. A value that
 * the user changed has an error instead.
 */
export function storedHeaderWarnings(
  values: ResponseHeadersPolicyValues,
  opened: ResponseHeadersPolicyValues | undefined,
): PolicyErrors {
  if (!opened) return {};
  const { xssProtection: xss, contentSecurityPolicy: content } = values;
  const storedValues = opened.customHeaders.map(({ value }) => value);
  return withoutEmpty({
    reportUri:
      xss.isOn && xss.reportUri === opened.xssProtection.reportUri
        ? responseHeaderProblem('X-XSS-Protection', xss.reportUri)
        : undefined,
    contentPolicy:
      content.isOn && content.policy === opened.contentSecurityPolicy.policy
        ? responseHeaderProblem('Content-Security-Policy', content.policy)
        : undefined,
    ...Object.fromEntries(
      values.customHeaders
        .map(({ name, value }, index) => ({ name, value, index }))
        .filter(({ value }) => storedValues.includes(value))
        .map(({ name, value, index }) => [
          customHeaderValueName(index),
          responseHeaderProblem(name, value),
        ]),
    ),
  });
}

const OFF = 'Off';

function describeList(choice: ListChoice, names: readonly string[], all: string): string {
  if (choice === 'all') return all;
  return choice === 'some' ? names.join(', ') : 'None';
}

function describeOverride(text: string, overridesOrigin: boolean): string {
  return overridesOrigin ? `${text} (origin override)` : text;
}

function describeCors(cors: CorsValues): FieldTexts {
  if (!cors.isOn) return { 'Configure CORS': OFF };
  return {
    'Configure CORS': 'On',
    [CORS_LABELS.origins]: describeList(cors.origins, linesOf(cors.originNames), 'All origins'),
    [CORS_LABELS.headers]: describeList(cors.headers, linesOf(cors.headerNames), 'All headers'),
    [CORS_LABELS.methods]: describeList(cors.methods, cors.methodNames, 'All HTTP methods'),
    [CORS_LABELS.exposed]: describeList(cors.exposed, linesOf(cors.exposedNames), 'All headers'),
    [CORS_LABELS.maxAge]: cors.maxAge.trim() ? `${cors.maxAge} seconds` : '',
    [CORS_LABELS.credentials]: yesNo(cors.allowsCredentials),
    'Origin override for CORS': yesNo(cors.overridesOrigin),
  };
}

function describeSecurityHeaders(values: ResponseHeadersPolicyValues) {
  const {
    strictTransportSecurity: transport,
    contentTypeOptions: contentType,
    frameOptions: frame,
    xssProtection: xss,
    referrerPolicy: referrer,
    contentSecurityPolicy: content,
  } = values;
  const transportText = [
    `max-age=${transport.maxAge}`,
    transport.includesSubdomains && 'includeSubDomains',
    transport.isPreloaded && 'preload',
  ]
    .filter(Boolean)
    .join('; ');
  const xssLabel = XSS_MODE_LABELS[xss.mode];
  const reportText = xss.mode === 'report' ? xssLabel : `${xssLabel}, with a report URI`;
  const xssText = xss.reportUri ? `${reportText}: ${xss.reportUri}` : xssLabel;
  const describe = (header: { isOn: boolean; overridesOrigin: boolean }, text: string) =>
    header.isOn ? describeOverride(text, header.overridesOrigin) : OFF;
  return {
    'Strict-Transport-Security': describe(transport, transportText),
    'X-Content-Type-Options': describe(contentType, 'nosniff'),
    'X-Frame-Options': describe(frame, frame.option),
    'X-XSS-Protection': describe(xss, xssText),
    'Referrer-Policy': describe(referrer, referrer.policy),
    'Content-Security-Policy': describe(content, content.policy),
  };
}

export const responseHeadersPolicyForm: PolicyForm<
  ResponseHeadersPolicySettings,
  ResponseHeadersPolicyValues
> = {
  newValues: NEW_VALUES,
  toValues,
  toSettings,
  validate,
  problemsOf: (values) => Object.values(storedHeaderWarnings(values, values)) as string[],
  sectionsOf: (values) => [
    { title: 'Cross-origin resource sharing (CORS)', texts: describeCors(values.cors) },
    { title: 'Security headers', texts: describeSecurityHeaders(values) },
    {
      title: 'Other headers',
      texts: {
        'Custom headers': values.customHeaders
          .map(({ name, value, overridesOrigin }) =>
            describeOverride(`${name}: ${value}`, overridesOrigin),
          )
          .join(', '),
        'Remove headers': linesOf(values.removedHeaders).join(', '),
        'Server-Timing header': values.serverTiming.isOn
          ? `Sampling rate ${values.serverTiming.samplingRate}`
          : OFF,
      },
    },
  ],
};

/** What a list of origins warns about: AWS takes more than the emulator compares. */
export function originsWarning(originNames: string): string | undefined {
  const isUnmatched = linesOf(originNames).some(
    (origin) => origin.includes(ALL) || !/^https?:/.test(origin),
  );
  return isUnmatched
    ? 'The emulator compares the whole origin, so one with an asterisk or without its protocol allows no site here.'
    : undefined;
}
