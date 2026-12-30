import type { CustomOriginConfig, Origin, OriginGroup } from '@aws-sdk/client-cloudfront';
import { assertCustomHeaders } from '../header-values.js';
import { forChangedFields, toItemList } from '../merge-changes.js';

/** "vpc" is one that another client made: Playground shows it and doesn't change its kind. */
export type OriginKind = 's3' | 'custom' | 'vpc';

export interface CustomHeader {
  name: string;
  value: string;
}

export interface OriginSettings {
  id: string;
  kind: OriginKind;
  domainName: string;
  path: string;
  originAccessControlId: string | null;
  /** "origin-access-identity/cloudfront/<ID>", for an S3 origin with a legacy identity. */
  originAccessIdentity: string | null;
  customHeaders: CustomHeader[];
  /** Null when Origin Shield is off. */
  shieldRegion: string | null;
  connectionAttempts: number;
  connectionTimeout: number;
  responseTimeout: number;
  /** Null when CloudFront enforces no maximum. */
  responseCompletionTimeout: number | null;
  // Only a custom origin has these
  protocolPolicy: string | null;
  httpPort: number | null;
  httpsPort: number | null;
  sslProtocols: string[];
  keepAliveTimeout: number | null;
  ipAddressType: string | null;
  httpVersion: string | null;
}

export interface OriginGroupSettings {
  id: string;
  /** The primary origin, then the secondary one. */
  originIds: string[];
  statusCodes: number[];
}

const DEFAULT_CONNECTION_ATTEMPTS = 3;
const DEFAULT_CONNECTION_TIMEOUT = 10;
const DEFAULT_RESPONSE_TIMEOUT = 30;
const DEFAULT_KEEP_ALIVE_TIMEOUT = 5;
const DEFAULT_HTTP_PORT = 80;
const DEFAULT_HTTPS_PORT = 443;
const DEFAULT_IP_ADDRESS_TYPE = 'ipv4';
const DEFAULT_HTTP_VERSION = 'http1.1';

function kindOf(origin: Origin): OriginKind {
  if (origin.VpcOriginConfig) return 'vpc';
  return origin.CustomOriginConfig ? 'custom' : 's3';
}

export function toOrigin(origin: Origin): OriginSettings {
  const custom = origin.CustomOriginConfig;
  return {
    id: origin.Id ?? '',
    kind: kindOf(origin),
    domainName: origin.DomainName ?? '',
    path: origin.OriginPath ?? '',
    originAccessControlId: origin.OriginAccessControlId || null,
    originAccessIdentity: origin.S3OriginConfig?.OriginAccessIdentity || null,
    customHeaders: (origin.CustomHeaders?.Items ?? []).map((header) => ({
      name: header.HeaderName ?? '',
      value: header.HeaderValue ?? '',
    })),
    shieldRegion: origin.OriginShield?.Enabled
      ? (origin.OriginShield.OriginShieldRegion ?? null)
      : null,
    connectionAttempts: origin.ConnectionAttempts ?? DEFAULT_CONNECTION_ATTEMPTS,
    connectionTimeout: origin.ConnectionTimeout ?? DEFAULT_CONNECTION_TIMEOUT,
    responseTimeout:
      (custom ?? origin.VpcOriginConfig ?? origin.S3OriginConfig)?.OriginReadTimeout ??
      DEFAULT_RESPONSE_TIMEOUT,
    responseCompletionTimeout: origin.ResponseCompletionTimeout ?? null,
    protocolPolicy: custom?.OriginProtocolPolicy ?? null,
    httpPort: custom?.HTTPPort ?? null,
    httpsPort: custom?.HTTPSPort ?? null,
    sslProtocols: custom?.OriginSslProtocols?.Items ?? [],
    keepAliveTimeout: custom ? (custom.OriginKeepaliveTimeout ?? DEFAULT_KEEP_ALIVE_TIMEOUT) : null,
    ipAddressType: custom ? (custom.IpAddressType ?? DEFAULT_IP_ADDRESS_TYPE) : null,
    httpVersion: custom ? (custom.OriginHttpVersion ?? DEFAULT_HTTP_VERSION) : null,
  };
}

function toCustomConfig(
  stored: CustomOriginConfig | undefined,
  settings: OriginSettings,
): CustomOriginConfig {
  const next: CustomOriginConfig = {
    HTTPPort: settings.httpPort ?? DEFAULT_HTTP_PORT,
    HTTPSPort: settings.httpsPort ?? DEFAULT_HTTPS_PORT,
    OriginProtocolPolicy: 'https-only',
    ...stored,
  };
  const before = stored
    ? toOrigin({ Id: '', DomainName: '', CustomOriginConfig: stored })
    : ({} as OriginSettings);
  forChangedFields(before, settings, {
    protocolPolicy: () =>
      (next.OriginProtocolPolicy = (settings.protocolPolicy ??
        'https-only') as CustomOriginConfig['OriginProtocolPolicy']),
    httpPort: () => (next.HTTPPort = settings.httpPort ?? DEFAULT_HTTP_PORT),
    httpsPort: () => (next.HTTPSPort = settings.httpsPort ?? DEFAULT_HTTPS_PORT),
    sslProtocols: () =>
      (next.OriginSslProtocols = toItemList(
        settings.sslProtocols,
      ) as CustomOriginConfig['OriginSslProtocols']),
    responseTimeout: () => (next.OriginReadTimeout = settings.responseTimeout),
    keepAliveTimeout: () =>
      (next.OriginKeepaliveTimeout = settings.keepAliveTimeout ?? DEFAULT_KEEP_ALIVE_TIMEOUT),
    ipAddressType: () =>
      (next.IpAddressType = (settings.ipAddressType ??
        DEFAULT_IP_ADDRESS_TYPE) as CustomOriginConfig['IpAddressType']),
    httpVersion: () =>
      (next.OriginHttpVersion = (settings.httpVersion ??
        DEFAULT_HTTP_VERSION) as CustomOriginConfig['OriginHttpVersion']),
  });
  return next;
}

/** The part of the origin that belongs to its kind. A new kind replaces the old one. */
function applyKind(next: Origin, stored: Origin, settings: OriginSettings): void {
  if (settings.kind === 'custom') {
    delete next.S3OriginConfig;
    delete next.VpcOriginConfig;
    next.CustomOriginConfig = toCustomConfig(stored.CustomOriginConfig, settings);
    return;
  }
  if (settings.kind === 'vpc') {
    if (stored.VpcOriginConfig) {
      next.VpcOriginConfig = {
        ...stored.VpcOriginConfig,
        OriginReadTimeout: settings.responseTimeout,
      };
    }
    return;
  }
  delete next.CustomOriginConfig;
  delete next.VpcOriginConfig;
  next.S3OriginConfig = {
    ...stored.S3OriginConfig,
    OriginAccessIdentity: settings.originAccessIdentity ?? '',
    OriginReadTimeout: settings.responseTimeout,
  };
}

/** The origin with these settings. What didn't change stays as CloudFront answered it. */
export function applyOrigin(stored: Origin, settings: OriginSettings): Origin {
  const next: Origin = { ...stored };
  const setKind = () => applyKind(next, stored, settings);
  const before = toOrigin(stored);
  forChangedFields(before, settings, {
    domainName: () => (next.DomainName = settings.domainName),
    path: () => (next.OriginPath = settings.path),
    originAccessControlId: () =>
      (next.OriginAccessControlId = settings.originAccessControlId ?? ''),
    customHeaders: () => {
      assertCustomHeaders(settings.customHeaders, before.customHeaders);
      next.CustomHeaders = toItemList(
        settings.customHeaders.map(({ name, value }) => ({ HeaderName: name, HeaderValue: value })),
      );
    },
    shieldRegion: () =>
      (next.OriginShield = settings.shieldRegion
        ? { Enabled: true, OriginShieldRegion: settings.shieldRegion }
        : { Enabled: false }),
    connectionAttempts: () => (next.ConnectionAttempts = settings.connectionAttempts),
    connectionTimeout: () => (next.ConnectionTimeout = settings.connectionTimeout),
    responseCompletionTimeout: () => {
      if (settings.responseCompletionTimeout === null) delete next.ResponseCompletionTimeout;
      else next.ResponseCompletionTimeout = settings.responseCompletionTimeout;
    },
    kind: setKind,
    originAccessIdentity: setKind,
    responseTimeout: setKind,
    protocolPolicy: setKind,
    httpPort: setKind,
    httpsPort: setKind,
    sslProtocols: setKind,
    keepAliveTimeout: setKind,
    ipAddressType: setKind,
    httpVersion: setKind,
  });
  return next;
}

export function newOrigin(settings: OriginSettings): Origin {
  // Every member that an update of a distribution must name. Only a create fills in missing ones
  const empty: Origin = {
    Id: settings.id,
    DomainName: settings.domainName,
    OriginPath: '',
    CustomHeaders: { Quantity: 0 },
    ConnectionAttempts: DEFAULT_CONNECTION_ATTEMPTS,
    ConnectionTimeout: DEFAULT_CONNECTION_TIMEOUT,
    OriginShield: { Enabled: false },
    OriginAccessControlId: '',
  };
  const origin = applyOrigin(empty, settings);
  // An S3 origin needs its member also without an identity
  if (settings.kind === 's3') applyKind(origin, empty, settings);
  return origin;
}

export function toOriginGroup(group: OriginGroup): OriginGroupSettings {
  return {
    id: group.Id ?? '',
    originIds: (group.Members?.Items ?? []).map((member) => member.OriginId ?? ''),
    statusCodes: [...(group.FailoverCriteria?.StatusCodes?.Items ?? [])].sort(
      (left, right) => left - right,
    ),
  };
}

export function applyOriginGroup(stored: OriginGroup, settings: OriginGroupSettings): OriginGroup {
  const next: OriginGroup = { ...stored };
  forChangedFields(toOriginGroup(stored), settings, {
    originIds: () =>
      (next.Members = {
        Quantity: settings.originIds.length,
        Items: settings.originIds.map((OriginId) => ({ OriginId })),
      }),
    statusCodes: () =>
      (next.FailoverCriteria = {
        ...stored.FailoverCriteria,
        StatusCodes: { Quantity: settings.statusCodes.length, Items: settings.statusCodes },
      }),
  });
  return next;
}
