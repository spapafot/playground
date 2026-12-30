import { errorsOfChanges, type FieldTexts } from '../../../utils/edited-form';
import type {
  CorsSettings,
  PolicyHeader,
  ResponseHeadersPolicySettings,
} from '../cloudfront-types';
import { headerNameErrors } from '../header-names';
import { linesOf } from './name-choice';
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
  xssProtection: { isOn: boolean; mode: XssMode; reportUri: string; overridesOrigin: boolean };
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
const SECONDS_ERROR = 'Enter a whole number of seconds.';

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
  xssProtection: { isOn: false, mode: 'block', reportUri: '', overridesOrigin: true },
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

function fromCorsValues(cors: CorsValues): CorsSettings | null {
  if (!cors.isOn) return null;
  return {
    allowedOrigins: namesOf(cors.origins, linesOf(cors.originNames), ALL),
    allowedHeaders: namesOf(cors.headers, linesOf(cors.headerNames), ALL),
    allowedMethods: namesOf(cors.methods, cors.methodNames, ALL_METHODS),
    exposedHeaders: namesOf(cors.exposed, linesOf(cors.exposedNames), ALL),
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

function toSettings(values: ResponseHeadersPolicyValues): ResponseHeadersPolicySettings {
  const {
    strictTransportSecurity: transport,
    contentTypeOptions: contentType,
    frameOptions: frame,
    xssProtection: xss,
    referrerPolicy: referrer,
    contentSecurityPolicy: content,
    serverTiming,
  } = values;
  return {
    name: values.name.trim(),
    description: values.description,
    cors: fromCorsValues(values.cors),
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
          blocks: xss.mode === 'block',
          reportUri: xss.mode === 'report' ? xss.reportUri.trim() : null,
          overridesOrigin: xss.overridesOrigin,
        }
      : null,
    referrerPolicy: referrer.isOn
      ? { policy: referrer.policy, overridesOrigin: referrer.overridesOrigin }
      : null,
    contentSecurityPolicy: content.isOn
      ? { policy: content.policy.trim(), overridesOrigin: content.overridesOrigin }
      : null,
    customHeaders: values.customHeaders.map((header) => ({ ...header, name: header.name.trim() })),
    removedHeaders: linesOf(values.removedHeaders),
    serverTiming: {
      isEnabled: serverTiming.isOn,
      samplingRate: serverTiming.isOn ? Number(serverTiming.samplingRate) : null,
    },
  };
}

function headerLinesError(text: string): string | undefined {
  const names = linesOf(text);
  if (names.length === 0) return 'Enter at least one header.';
  return Object.values(headerNameErrors(names))[0];
}

function corsErrors(cors: CorsValues): PolicyErrors {
  if (!cors.isOn) return {};
  const origins = linesOf(cors.originNames);
  let originNames: string | undefined;
  if (cors.origins !== 'all') {
    if (origins.length === 0) originNames = 'Enter at least one origin.';
    else if (!origins.every((origin) => ORIGIN_PATTERN.test(origin))) {
      originNames = 'Enter origins such as https://www.example.com, without a path.';
    }
  }
  return {
    originNames,
    headerNames: cors.headers === 'some' ? headerLinesError(cors.headerNames) : undefined,
    methodNames:
      cors.methods === 'some' && cors.methodNames.length === 0 ? 'Choose a method.' : undefined,
    exposedNames: cors.exposed === 'some' ? headerLinesError(cors.exposedNames) : undefined,
    corsMaxAge:
      cors.maxAge.trim() && !SECONDS_PATTERN.test(cors.maxAge.trim()) ? SECONDS_ERROR : undefined,
  };
}

/** Errors of custom headers have the position in their name. */
export function customHeaderErrorName(index: number): string {
  return `customHeader${index}`;
}

function validate(
  values: ResponseHeadersPolicyValues,
  opened: ResponseHeadersPolicyValues | undefined,
): PolicyErrors {
  const { strictTransportSecurity: transport, xssProtection: xss, serverTiming } = values;
  const { contentSecurityPolicy: content } = values;
  const headerErrors = headerNameErrors(values.customHeaders.map(({ name }) => name));
  const removed = linesOf(values.removedHeaders);
  const rate = serverTiming.samplingRate.trim();
  const errors = withoutEmpty({
    ...baseErrors(values),
    ...corsErrors(values.cors),
    transportMaxAge:
      transport.isOn && !SECONDS_PATTERN.test(transport.maxAge.trim()) ? SECONDS_ERROR : undefined,
    reportUri:
      xss.isOn && xss.mode === 'report' && !xss.reportUri.trim()
        ? 'Enter the URI that gets the reports.'
        : undefined,
    contentPolicy: content.isOn && !content.policy.trim() ? 'Enter a policy.' : undefined,
    ...Object.fromEntries(
      Object.entries(headerErrors).map(([index, error]) => [
        customHeaderErrorName(Number(index)),
        error,
      ]),
    ),
    removedHeaders: removed.length > 0 ? headerLinesError(values.removedHeaders) : undefined,
    samplingRate:
      serverTiming.isOn && (!RATE_PATTERN.test(rate) || Number(rate) > MAX_RATE)
        ? `Enter a number from 0 to ${MAX_RATE} with up to four decimal places.`
        : undefined,
  });
  return errorsOfChanges(errors, values, opened, {
    originNames: ['cors'],
    headerNames: ['cors'],
    methodNames: ['cors'],
    exposedNames: ['cors'],
    corsMaxAge: ['cors'],
    transportMaxAge: ['strictTransportSecurity'],
    reportUri: ['xssProtection'],
    contentPolicy: ['contentSecurityPolicy'],
    ...Object.fromEntries(
      Object.keys(headerErrors).map((index) => [
        customHeaderErrorName(Number(index)),
        ['customHeaders'] as const,
      ]),
    ),
    samplingRate: ['serverTiming'],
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
  const xssText =
    xss.mode === 'report'
      ? `${XSS_MODE_LABELS.report}: ${xss.reportUri}`
      : XSS_MODE_LABELS[xss.mode];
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
