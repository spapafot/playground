import { errorsOfChanges, reapplyFields } from '../../../utils/edited-form';
import type { CustomHeader, Origin } from '../cloudfront-types';
import { headerNameErrors } from '../header-names';
import { HEADER_VALUE_ERROR, isHeaderValue } from '../header-values';
import { typedText } from '../typed-text';

const BUCKET_DOMAIN_PATTERN = /^.+\.s3(?:\.[a-z0-9-]+)?\.amazonaws\.com$/;
const WEBSITE_DOMAIN_PATTERN = /^.+\.s3-website[.-][a-z0-9-]+\.amazonaws\.com$/;
const FUNCTION_URL_PATTERN = /^[a-z0-9]+\.lambda-url\.[a-z0-9-]+\.on\.aws$/;
const API_DOMAIN_PATTERN = /^[a-z0-9]+\.execute-api\.[a-z0-9-]+\.amazonaws\.com$/;
/** The emulator's load balancers answer at an address of this machine. */
const LOCAL_ADDRESS_PATTERN = /^(?:127\.0\.0\.1|(?:.+\.)?localhost):\d+$/;
const DOMAIN_PATTERN = /^[A-Za-z0-9_](?:[A-Za-z0-9._-]*[A-Za-z0-9])?(?::\d{1,5})?$/;
const PATH_PATTERN = /^\/\S*[^\s/]$/;
const MAX_NAME_LENGTH = 128;
const DEFAULT_REGION = 'us-east-1';

/** From the newest to the oldest. The form offers the oldest one that CloudFront may use. */
export const SSL_PROTOCOLS = ['TLSv1.2', 'TLSv1.1', 'TLSv1', 'SSLv3'];

export type OriginAccess = 'public' | 'control' | 'identity';
/** The types of the origin access controls that a form of an origin offers. */
export type ControlType = 's3' | 'lambda';
/** What the domain name says about the origin. */
export type OriginDomainKind = 's3' | 's3-website' | 'function-url' | 'api' | 'local' | 'other';

export interface OriginValues {
  domainName: string;
  path: string;
  name: string;
  protocolPolicy: string;
  httpPort: string;
  httpsPort: string;
  sslProtocols: string[];
  access: OriginAccess;
  /** One of each type, because a new domain name can need the other type. */
  accessControlIds: Readonly<Record<ControlType, string | null>>;
  customHeaders: CustomHeader[];
  hasShield: boolean;
  shieldRegion: string;
  connectionAttempts: string;
  connectionTimeout: string;
  responseTimeout: string;
  hasCompletionTimeout: boolean;
  responseCompletionTimeout: string;
  keepAliveTimeout: string;
  ipAddressType: string;
  httpVersion: string;
}

type NumberField =
  | 'connectionAttempts'
  | 'connectionTimeout'
  | 'responseTimeout'
  | 'keepAliveTimeout'
  | 'responseCompletionTimeout';

export type OriginErrors = Partial<
  Record<
    | 'domainName'
    | 'path'
    | 'name'
    | 'httpPort'
    | 'httpsPort'
    | 'originAccessControlId'
    | NumberField,
    string
  >
> & {
  /** By the index of the row. */
  customHeaders?: Record<number, { name?: string; value?: string }>;
};

/** Errors of these fields are in the closed section "Additional settings". */
export const ADDITIONAL_FIELDS: readonly NumberField[] = [
  'connectionAttempts',
  'connectionTimeout',
  'responseTimeout',
  'keepAliveTimeout',
  'responseCompletionTimeout',
];

const RANGES: Readonly<Record<NumberField, [number, number]>> = {
  connectionAttempts: [1, 3],
  connectionTimeout: [1, 10],
  responseTimeout: [1, 120],
  keepAliveTimeout: [1, 120],
  responseCompletionTimeout: [1, 3600],
};

export function domainKindOf(domainName: string): OriginDomainKind {
  const domain = domainName.trim();
  if (WEBSITE_DOMAIN_PATTERN.test(domain)) return 's3-website';
  if (BUCKET_DOMAIN_PATTERN.test(domain)) return 's3';
  if (FUNCTION_URL_PATTERN.test(domain)) return 'function-url';
  if (API_DOMAIN_PATTERN.test(domain)) return 'api';
  return LOCAL_ADDRESS_PATTERN.test(domain) ? 'local' : 'other';
}

/** The website of a bucket speaks only HTTP, and so does a load balancer without a certificate. */
export function protocolFor(domainName: string): string {
  return ['s3-website', 'local'].includes(domainKindOf(domainName)) ? 'http-only' : 'https-only';
}

/** An origin that another client made can have a kind that its domain name doesn't show. */
export function originKindOf(domainName: string, stored: Origin | undefined): Origin['kind'] {
  if (stored?.kind === 'vpc' || stored?.domainName === domainName.trim()) return stored.kind;
  return domainKindOf(domainName) === 's3' ? 's3' : 'custom';
}

/** CloudFront signs requests to buckets and to functions, each with a control of its own type. */
export function controlTypeOf(
  domainName: string,
  stored: Origin | undefined,
): ControlType | undefined {
  const kind = originKindOf(domainName, stored);
  if (kind === 'vpc') return undefined;
  const domainKind = domainKindOf(domainName);
  // A custom origin can have the domain of a bucket, and CloudFront doesn't sign its requests then
  if (domainKind === 's3') return kind === 's3' ? 's3' : undefined;
  return domainKind === 'function-url' ? 'lambda' : undefined;
}

function accessOf(origin: Origin): OriginAccess {
  if (origin.originAccessControlId) return 'control';
  return origin.originAccessIdentity ? 'identity' : 'public';
}

/** Only a bucket can have an access identity, so with another domain name the choice starts over. */
export function accessFor(controlType: ControlType, { access }: OriginValues): OriginAccess {
  return access === 'identity' && controlType !== 's3' ? 'control' : access;
}

export const ACCESS_LABELS: Readonly<Record<OriginAccess, string>> = {
  public: 'Public',
  control: 'Origin access control settings (recommended)',
  identity: 'Legacy access identities',
};

export const PROTOCOL_LABELS: Readonly<Record<string, string>> = {
  'http-only': 'HTTP only',
  'https-only': 'HTTPS only',
  'match-viewer': 'Match viewer',
};

export const IP_ADDRESS_LABELS: Readonly<Record<string, string>> = {
  ipv4: 'IPv4-only',
  ipv6: 'IPv6-only',
  dualstack: 'Dualstack (IPv4 and IPv6)',
};

export const ORIGIN_HTTP_VERSION_LABELS: Readonly<Record<string, string>> = {
  'http1.1': 'HTTP/1.1',
  http2: 'HTTP/2',
};

/** The oldest protocol that CloudFront may use stands for the whole list. */
export function oldestSslProtocol(protocols: readonly string[]): string {
  return SSL_PROTOCOLS.filter((protocol) => protocols.includes(protocol)).at(-1) ?? 'TLSv1.2';
}

export const NEW_ORIGIN_VALUES: OriginValues = {
  domainName: '',
  path: '',
  name: '',
  protocolPolicy: 'https-only',
  httpPort: '80',
  httpsPort: '443',
  sslProtocols: ['TLSv1.2'],
  access: 'control',
  accessControlIds: { s3: null, lambda: null },
  customHeaders: [],
  hasShield: false,
  shieldRegion: DEFAULT_REGION,
  connectionAttempts: '3',
  connectionTimeout: '10',
  responseTimeout: '30',
  hasCompletionTimeout: false,
  responseCompletionTimeout: '60',
  keepAliveTimeout: '5',
  ipAddressType: 'ipv4',
  httpVersion: 'http1.1',
};

export function toOriginValues(origin: Origin | undefined): OriginValues {
  if (!origin) return NEW_ORIGIN_VALUES;
  const defaults = NEW_ORIGIN_VALUES;
  const controlType = controlTypeOf(origin.domainName, origin);
  return {
    domainName: origin.domainName,
    path: origin.path,
    name: origin.id,
    protocolPolicy: origin.protocolPolicy ?? defaults.protocolPolicy,
    httpPort: String(origin.httpPort ?? defaults.httpPort),
    httpsPort: String(origin.httpsPort ?? defaults.httpsPort),
    sslProtocols: origin.sslProtocols.length > 0 ? origin.sslProtocols : defaults.sslProtocols,
    access: accessOf(origin),
    accessControlIds: {
      ...defaults.accessControlIds,
      ...(controlType && { [controlType]: origin.originAccessControlId }),
    },
    customHeaders: origin.customHeaders,
    hasShield: origin.shieldRegion !== null,
    shieldRegion: origin.shieldRegion ?? defaults.shieldRegion,
    connectionAttempts: String(origin.connectionAttempts),
    connectionTimeout: String(origin.connectionTimeout),
    responseTimeout: String(origin.responseTimeout),
    hasCompletionTimeout: origin.responseCompletionTimeout !== null,
    responseCompletionTimeout: String(
      origin.responseCompletionTimeout ?? defaults.responseCompletionTimeout,
    ),
    keepAliveTimeout: String(origin.keepAliveTimeout ?? defaults.keepAliveTimeout),
    ipAddressType: origin.ipAddressType ?? defaults.ipAddressType,
    httpVersion: origin.httpVersion ?? defaults.httpVersion,
  };
}

function accessSettings(
  values: OriginValues,
  stored: Origin | undefined,
): Pick<Origin, 'originAccessControlId' | 'originAccessIdentity'> {
  const controlType = controlTypeOf(values.domainName, stored);
  if (!controlType) {
    // The form doesn't show the access of such an origin, so it stays or goes with the domain
    const kept = stored?.domainName === values.domainName.trim() ? stored : undefined;
    return {
      originAccessControlId: kept?.originAccessControlId ?? null,
      originAccessIdentity: kept?.originAccessIdentity ?? null,
    };
  }
  const access = accessFor(controlType, values);
  return {
    originAccessControlId: access === 'control' ? values.accessControlIds[controlType] : null,
    originAccessIdentity: access === 'identity' ? (stored?.originAccessIdentity ?? null) : null,
  };
}

export function fromOriginValues(values: OriginValues, stored: Origin | undefined): Origin {
  const kind = originKindOf(values.domainName, stored);
  const isCustom = kind === 'custom';
  const storedNames = stored?.customHeaders.map(({ name }) => name) ?? [];
  return {
    id: values.name.trim(),
    kind,
    domainName: typedText(values.domainName, stored?.domainName),
    path: typedText(values.path, stored?.path),
    ...accessSettings(values, stored),
    customHeaders: values.customHeaders.map(({ name, value }) => ({
      name: typedText(name, ...storedNames),
      value,
    })),
    shieldRegion: values.hasShield ? values.shieldRegion : null,
    connectionAttempts: Number(values.connectionAttempts),
    connectionTimeout: Number(values.connectionTimeout),
    responseTimeout: Number(values.responseTimeout),
    responseCompletionTimeout: values.hasCompletionTimeout
      ? Number(values.responseCompletionTimeout)
      : null,
    protocolPolicy: isCustom ? values.protocolPolicy : null,
    httpPort: isCustom ? Number(values.httpPort) : null,
    httpsPort: isCustom ? Number(values.httpsPort) : null,
    sslProtocols: isCustom ? values.sslProtocols : [],
    keepAliveTimeout: isCustom ? Number(values.keepAliveTimeout) : null,
    ipAddressType: isCustom ? values.ipAddressType : null,
    httpVersion: isCustom ? values.httpVersion : null,
  };
}

function rangeError(value: string, [min, max]: [number, number]): string | undefined {
  const number = Number(value);
  const isValid = value.trim() !== '' && Number.isInteger(number) && number >= min && number <= max;
  return isValid ? undefined : `Enter a whole number from ${min} to ${max}.`;
}

function portError(value: string): string | undefined {
  const port = Number(value);
  const isValid =
    port === 80 || port === 443 || (Number.isInteger(port) && port >= 1024 && port <= 65535);
  return isValid ? undefined : 'Enter 80, 443 or a port from 1024 to 65535.';
}

function headerErrors(headers: readonly CustomHeader[], stored: readonly CustomHeader[] = []) {
  const nameErrors = headerNameErrors(
    headers.map(({ name }) => name),
    stored.map(({ name }) => name),
  );
  const storedValues = stored.map(({ value }) => value);
  return Object.fromEntries(
    headers.flatMap(({ value }, index) => {
      const hasValueError = !isHeaderValue(value) && !storedValues.includes(value);
      const errors = {
        ...(nameErrors[index] && { name: nameErrors[index] }),
        ...(hasValueError && { value: HEADER_VALUE_ERROR }),
      };
      return Object.keys(errors).length > 0 ? [[index, errors]] : [];
    }),
  );
}

export function domainError(domainName: string): string | undefined {
  if (!domainName.trim()) return 'Choose an origin, or enter its domain name.';
  return DOMAIN_PATTERN.test(domainName.trim())
    ? undefined
    : 'Enter a domain name without a protocol or a path, such as www.example.com.';
}

interface ValidationContext {
  /** Names of the other origins and origin groups. */
  takenNames: readonly string[];
  stored: Origin | undefined;
}

export function validateOrigin(
  values: OriginValues,
  opened: OriginValues | undefined,
  { takenNames, stored }: ValidationContext,
): OriginErrors {
  const isCustom = originKindOf(values.domainName, stored) === 'custom';
  const controlType = controlTypeOf(values.domainName, stored);
  const path = values.path.trim();
  const name = values.name.trim();
  const headers = headerErrors(values.customHeaders, opened?.customHeaders);
  const numberFields = ADDITIONAL_FIELDS.filter((field) => {
    if (field === 'keepAliveTimeout') return isCustom;
    return field !== 'responseCompletionTimeout' || values.hasCompletionTimeout;
  });
  const isCompletionTooShort =
    values.hasCompletionTimeout &&
    Number(values.responseCompletionTimeout) < Number(values.responseTimeout);
  let nameError: string | undefined;
  if (!name) nameError = 'Enter a name for this origin.';
  else if (name.length > MAX_NAME_LENGTH) {
    nameError = `The name can have up to ${MAX_NAME_LENGTH} characters.`;
  } else if (takenNames.includes(name)) {
    nameError = 'Another origin or origin group of the distribution has this name.';
  }
  const all: OriginErrors = {
    domainName: domainError(values.domainName),
    path:
      path && !PATH_PATTERN.test(path)
        ? 'Enter a path that starts with a slash and has none at its end, such as /images.'
        : undefined,
    name: nameError,
    httpPort: isCustom ? portError(values.httpPort) : undefined,
    httpsPort: isCustom ? portError(values.httpsPort) : undefined,
    originAccessControlId:
      controlType &&
      accessFor(controlType, values) === 'control' &&
      !values.accessControlIds[controlType]
        ? 'Choose an origin access control, or create one.'
        : undefined,
    ...Object.fromEntries(
      numberFields.map((field) => [field, rangeError(values[field], RANGES[field])]),
    ),
    ...(isCompletionTooShort && {
      responseCompletionTimeout: 'Enter at least the response timeout.',
    }),
    customHeaders: Object.keys(headers).length > 0 ? headers : undefined,
  };
  const errors = Object.fromEntries(
    Object.entries(all).filter(([, error]) => error !== undefined),
  ) as OriginErrors;
  return errorsOfChanges(errors, values, opened, {
    originAccessControlId: ['accessControlIds', 'access', 'domainName'],
    responseCompletionTimeout: [
      'responseCompletionTimeout',
      'hasCompletionTimeout',
      'responseTimeout',
    ],
  });
}

/** Fields that make sense only together, as the API groups them too. */
export function reapplyOrigin(opened: OriginValues, current: OriginValues, reopened: OriginValues) {
  return reapplyFields(opened, current, reopened, [
    ['domainName', 'protocolPolicy', 'httpPort', 'httpsPort', 'access', 'accessControlIds'],
    ['hasShield', 'shieldRegion'],
    ['responseTimeout', 'hasCompletionTimeout', 'responseCompletionTimeout'],
  ]);
}
