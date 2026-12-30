import type {
  CacheBehavior,
  DefaultCacheBehavior,
  ForwardedValues,
  Method,
} from '@aws-sdk/client-cloudfront';
import { forChangedFields, toItemList } from '../merge-changes.js';
import {
  type EdgeFunctions,
  FUNCTION_FIELDS,
  type FunctionField,
  setEdgeFunction,
  toEdgeFunctions,
} from './edge-functions.js';

/** The settings that cache and origin request policies replace. */
export interface LegacyCacheSettings {
  /** ["*"] for all headers. */
  headers: string[];
  queryStrings: 'none' | 'all' | 'some';
  queryStringNames: string[];
  cookies: string;
  cookieNames: string[];
  minTtl: number;
  defaultTtl: number;
  maxTtl: number;
}

export interface BehaviorSettings extends EdgeFunctions {
  /** Null for the default behavior, which takes every request that no other one matches. */
  pathPattern: string | null;
  /** The ID of an origin or of an origin group. */
  targetOriginId: string;
  isCompressed: boolean;
  viewerProtocolPolicy: string;
  allowedMethods: string[];
  cachedMethods: string[];
  cachePolicyId: string | null;
  originRequestPolicyId: string | null;
  responseHeadersPolicyId: string | null;
  /** Null when a cache policy decides. */
  legacyCache: LegacyCacheSettings | null;
  isSmoothStreaming: boolean;
  /** With one of them, viewers need a signed URL or signed cookies. */
  trustedKeyGroupIds: string[];
  /** Accounts, or "self". The way before key groups. */
  trustedSigners: string[];
}

/** CloudFront answers them in another order than they were sent in. */
const METHOD_ORDER = ['GET', 'HEAD', 'OPTIONS', 'PUT', 'POST', 'PATCH', 'DELETE'];
const DEFAULT_METHODS = ['GET', 'HEAD'];
const DEFAULT_TTL = 86_400;
const DEFAULT_MAX_TTL = 31_536_000;

type AnyBehavior = CacheBehavior | DefaultCacheBehavior;

function inOrder(methods: readonly string[] | undefined): string[] {
  const known = methods ?? DEFAULT_METHODS;
  return [...known].sort((left, right) => METHOD_ORDER.indexOf(left) - METHOD_ORDER.indexOf(right));
}

function queryStringsOf(values: ForwardedValues): LegacyCacheSettings['queryStrings'] {
  if (!values.QueryString) return 'none';
  return values.QueryStringCacheKeys?.Items?.length ? 'some' : 'all';
}

function toLegacyCache(behavior: AnyBehavior): LegacyCacheSettings | null {
  const values = behavior.ForwardedValues;
  if (!values) return null;
  return {
    headers: values.Headers?.Items ?? [],
    queryStrings: queryStringsOf(values),
    queryStringNames: values.QueryStringCacheKeys?.Items ?? [],
    cookies: values.Cookies?.Forward ?? 'none',
    cookieNames: values.Cookies?.WhitelistedNames?.Items ?? [],
    minTtl: behavior.MinTTL ?? 0,
    defaultTtl: behavior.DefaultTTL ?? DEFAULT_TTL,
    maxTtl: behavior.MaxTTL ?? DEFAULT_MAX_TTL,
  };
}

export function toBehavior(behavior: AnyBehavior): BehaviorSettings {
  return {
    pathPattern: 'PathPattern' in behavior ? (behavior.PathPattern ?? '') : null,
    targetOriginId: behavior.TargetOriginId ?? '',
    isCompressed: behavior.Compress ?? false,
    viewerProtocolPolicy: behavior.ViewerProtocolPolicy ?? '',
    allowedMethods: inOrder(behavior.AllowedMethods?.Items),
    cachedMethods: inOrder(behavior.AllowedMethods?.CachedMethods?.Items),
    cachePolicyId: behavior.CachePolicyId || null,
    originRequestPolicyId: behavior.OriginRequestPolicyId || null,
    responseHeadersPolicyId: behavior.ResponseHeadersPolicyId || null,
    legacyCache: toLegacyCache(behavior),
    isSmoothStreaming: behavior.SmoothStreaming ?? false,
    trustedKeyGroupIds: behavior.TrustedKeyGroups?.Items ?? [],
    trustedSigners: behavior.TrustedSigners?.Items ?? [],
    ...toEdgeFunctions(behavior),
  };
}

function toForwardedValues(
  stored: ForwardedValues | undefined,
  legacy: LegacyCacheSettings,
): ForwardedValues {
  const isSome = legacy.queryStrings === 'some';
  return {
    ...stored,
    QueryString: legacy.queryStrings !== 'none',
    QueryStringCacheKeys: toItemList(isSome ? legacy.queryStringNames : []),
    Cookies: {
      Forward: legacy.cookies as 'none' | 'all' | 'whitelist',
      ...(legacy.cookies === 'whitelist' && { WhitelistedNames: toItemList(legacy.cookieNames) }),
    },
    Headers: toItemList(legacy.headers),
  };
}

/** A cache policy and the legacy settings exclude each other, so one of them always goes. */
function applyCache(next: AnyBehavior, stored: AnyBehavior, settings: BehaviorSettings): void {
  const { legacyCache } = settings;
  setOrRemove(next, 'OriginRequestPolicyId', settings.originRequestPolicyId);
  if (!legacyCache) {
    delete next.ForwardedValues;
    delete next.MinTTL;
    delete next.DefaultTTL;
    delete next.MaxTTL;
    setOrRemove(next, 'CachePolicyId', settings.cachePolicyId);
    return;
  }
  delete next.CachePolicyId;
  next.ForwardedValues = toForwardedValues(stored.ForwardedValues, legacyCache);
  next.MinTTL = legacyCache.minTtl;
  next.DefaultTTL = legacyCache.defaultTtl;
  next.MaxTTL = legacyCache.maxTtl;
}

function setOrRemove(
  behavior: AnyBehavior,
  member: 'CachePolicyId' | 'OriginRequestPolicyId' | 'ResponseHeadersPolicyId',
  policyId: string | null,
): void {
  if (policyId) behavior[member] = policyId;
  else delete behavior[member];
}

function toTrusted(items: readonly string[]) {
  return { Enabled: items.length > 0, ...toItemList(items) };
}

/** The behavior with these settings. What didn't change stays as CloudFront answered it. */
export function applyBehavior<Behavior extends AnyBehavior>(
  stored: Behavior,
  settings: BehaviorSettings,
): Behavior {
  const next: Behavior = { ...stored };
  const setMethods = () => {
    next.AllowedMethods = {
      ...(toItemList(settings.allowedMethods) as { Quantity: number; Items: Method[] }),
      CachedMethods: toItemList(settings.cachedMethods) as { Quantity: number; Items: Method[] },
    };
  };
  const setCache = () => applyCache(next, stored, settings);
  const functionWriters = Object.fromEntries(
    FUNCTION_FIELDS.map((field) => [field, () => setEdgeFunction(next, field, settings[field])]),
  ) as Record<FunctionField, () => void>;
  forChangedFields(toBehavior(stored), settings, {
    pathPattern: () => {
      if (settings.pathPattern !== null) {
        (next as CacheBehavior).PathPattern = settings.pathPattern;
      }
    },
    targetOriginId: () => (next.TargetOriginId = settings.targetOriginId),
    isCompressed: () => (next.Compress = settings.isCompressed),
    viewerProtocolPolicy: () =>
      (next.ViewerProtocolPolicy =
        settings.viewerProtocolPolicy as AnyBehavior['ViewerProtocolPolicy']),
    allowedMethods: setMethods,
    cachedMethods: setMethods,
    cachePolicyId: setCache,
    originRequestPolicyId: setCache,
    legacyCache: setCache,
    responseHeadersPolicyId: () =>
      setOrRemove(next, 'ResponseHeadersPolicyId', settings.responseHeadersPolicyId),
    isSmoothStreaming: () => (next.SmoothStreaming = settings.isSmoothStreaming),
    trustedKeyGroupIds: () => (next.TrustedKeyGroups = toTrusted(settings.trustedKeyGroupIds)),
    trustedSigners: () => (next.TrustedSigners = toTrusted(settings.trustedSigners)),
    ...functionWriters,
  });
  return next;
}

/**
 * Every member that an update of a distribution must name. Only a create fills in the ones that
 * are missing.
 */
function emptyBehavior(targetOriginId: string): DefaultCacheBehavior {
  return {
    TargetOriginId: targetOriginId,
    ViewerProtocolPolicy: 'allow-all',
    TrustedSigners: toTrusted([]),
    TrustedKeyGroups: toTrusted([]),
    AllowedMethods: {
      Quantity: 2,
      Items: ['GET', 'HEAD'],
      CachedMethods: { Quantity: 2, Items: ['GET', 'HEAD'] },
    },
    SmoothStreaming: false,
    Compress: false,
    LambdaFunctionAssociations: { Quantity: 0 },
    FunctionAssociations: { Quantity: 0 },
    FieldLevelEncryptionId: '',
  };
}

export function newDefaultBehavior(settings: BehaviorSettings): DefaultCacheBehavior {
  return applyBehavior(emptyBehavior(settings.targetOriginId), settings);
}

export function newBehavior(settings: BehaviorSettings): CacheBehavior {
  const empty: CacheBehavior = {
    PathPattern: settings.pathPattern ?? '',
    ...emptyBehavior(settings.targetOriginId),
  };
  return applyBehavior(empty, settings);
}
