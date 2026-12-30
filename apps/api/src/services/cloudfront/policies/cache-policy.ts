import {
  type CachePolicy,
  type CachePolicyConfig,
  type CachePolicyCookiesConfig,
  type CachePolicyHeadersConfig,
  type CachePolicyQueryStringsConfig,
  CreateCachePolicyCommand,
  DeleteCachePolicyCommand,
  GetCachePolicyCommand,
  ListCachePoliciesCommand,
  type ParametersInCacheKeyAndForwardedToOrigin,
  UpdateCachePolicyCommand,
} from '@aws-sdk/client-cloudfront';
import { forChangedFields, toItemList } from '../merge-changes.js';
import type { NameChoice, PolicyAnswer, PolicyBase, PolicyKind } from './policy-kind.js';

export interface CachePolicySettings extends PolicyBase {
  minTtl: number;
  defaultTtl: number;
  maxTtl: number;
  headers: NameChoice;
  queryStrings: NameChoice;
  cookies: NameChoice;
  supportsGzip: boolean;
  supportsBrotli: boolean;
}

const NONE = 'none';
const DEFAULT_TTL = 86_400;
const DEFAULT_MAX_TTL = 31_536_000;

function toSettings(config: CachePolicyConfig): CachePolicySettings {
  const key = config.ParametersInCacheKeyAndForwardedToOrigin;
  return {
    name: config.Name ?? '',
    description: config.Comment ?? '',
    minTtl: config.MinTTL ?? 0,
    defaultTtl: config.DefaultTTL ?? DEFAULT_TTL,
    maxTtl: config.MaxTTL ?? DEFAULT_MAX_TTL,
    headers: {
      behavior: key?.HeadersConfig?.HeaderBehavior ?? NONE,
      names: key?.HeadersConfig?.Headers?.Items ?? [],
    },
    queryStrings: {
      behavior: key?.QueryStringsConfig?.QueryStringBehavior ?? NONE,
      names: key?.QueryStringsConfig?.QueryStrings?.Items ?? [],
    },
    cookies: {
      behavior: key?.CookiesConfig?.CookieBehavior ?? NONE,
      names: key?.CookiesConfig?.Cookies?.Items ?? [],
    },
    supportsGzip: key?.EnableAcceptEncodingGzip ?? false,
    supportsBrotli: key?.EnableAcceptEncodingBrotli ?? false,
  };
}

const EMPTY_KEY: ParametersInCacheKeyAndForwardedToOrigin = {
  EnableAcceptEncodingGzip: false,
  EnableAcceptEncodingBrotli: false,
  HeadersConfig: { HeaderBehavior: NONE },
  QueryStringsConfig: { QueryStringBehavior: NONE },
  CookiesConfig: { CookieBehavior: NONE },
};

function applySettings(
  stored: CachePolicyConfig,
  settings: CachePolicySettings,
): CachePolicyConfig {
  const next: CachePolicyConfig = { ...stored };
  const key = { ...(stored.ParametersInCacheKeyAndForwardedToOrigin ?? EMPTY_KEY) };
  const { headers, queryStrings, cookies } = settings;
  forChangedFields(toSettings(stored), settings, {
    name: () => (next.Name = settings.name),
    description: () => (next.Comment = settings.description),
    minTtl: () => (next.MinTTL = settings.minTtl),
    defaultTtl: () => (next.DefaultTTL = settings.defaultTtl),
    maxTtl: () => (next.MaxTTL = settings.maxTtl),
    headers: () => {
      key.HeadersConfig = {
        HeaderBehavior: headers.behavior as CachePolicyHeadersConfig['HeaderBehavior'],
        ...(headers.names.length > 0 && { Headers: toItemList(headers.names) }),
      };
    },
    queryStrings: () => {
      key.QueryStringsConfig = {
        QueryStringBehavior:
          queryStrings.behavior as CachePolicyQueryStringsConfig['QueryStringBehavior'],
        ...(queryStrings.names.length > 0 && { QueryStrings: toItemList(queryStrings.names) }),
      };
    },
    cookies: () => {
      key.CookiesConfig = {
        CookieBehavior: cookies.behavior as CachePolicyCookiesConfig['CookieBehavior'],
        ...(cookies.names.length > 0 && { Cookies: toItemList(cookies.names) }),
      };
    },
    supportsGzip: () => (key.EnableAcceptEncodingGzip = settings.supportsGzip),
    supportsBrotli: () => (key.EnableAcceptEncodingBrotli = settings.supportsBrotli),
  });
  next.ParametersInCacheKeyAndForwardedToOrigin = key;
  return next;
}

function toAnswer(policy: CachePolicy | undefined): PolicyAnswer<CachePolicyConfig> {
  return {
    Id: policy?.Id,
    LastModifiedTime: policy?.LastModifiedTime,
    config: policy?.CachePolicyConfig,
  };
}

export const cachePolicyKind: PolicyKind<CachePolicyConfig, CachePolicySettings> = {
  subject: 'The cache policy',
  member: 'CachePolicyId',
  emptyConfig: {
    Name: '',
    Comment: '',
    MinTTL: 0,
    DefaultTTL: 0,
    MaxTTL: 0,
    ParametersInCacheKeyAndForwardedToOrigin: EMPTY_KEY,
  },
  listPage: async (client, Marker) => {
    const { CachePolicyList: list } = await client.send(new ListCachePoliciesCommand({ Marker }));
    return {
      Items: (list?.Items ?? []).map(({ Type, CachePolicy: policy }) => ({
        type: Type,
        policy: toAnswer(policy),
      })),
      NextMarker: list?.NextMarker,
    };
  },
  read: async (client, Id) => {
    const { CachePolicy: policy, ETag } = await client.send(new GetCachePolicyCommand({ Id }));
    return { policy: toAnswer(policy), eTag: ETag };
  },
  create: async (client, config) =>
    (await client.send(new CreateCachePolicyCommand({ CachePolicyConfig: config }))).CachePolicy
      ?.Id,
  update: (client, Id, IfMatch, config) =>
    client.send(new UpdateCachePolicyCommand({ Id, IfMatch, CachePolicyConfig: config })),
  remove: (client, Id, IfMatch) => client.send(new DeleteCachePolicyCommand({ Id, IfMatch })),
  toSettings,
  groups: [['minTtl', 'defaultTtl', 'maxTtl']],
  applySettings,
};
