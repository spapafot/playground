import {
  CreateOriginRequestPolicyCommand,
  DeleteOriginRequestPolicyCommand,
  GetOriginRequestPolicyCommand,
  ListOriginRequestPoliciesCommand,
  type OriginRequestPolicy,
  type OriginRequestPolicyConfig,
  type OriginRequestPolicyCookiesConfig,
  type OriginRequestPolicyHeadersConfig,
  type OriginRequestPolicyQueryStringsConfig,
  UpdateOriginRequestPolicyCommand,
} from '@aws-sdk/client-cloudfront';
import { forChangedFields, toItemList } from '../merge-changes.js';
import type { NameChoice, PolicyAnswer, PolicyBase, PolicyKind } from './policy-kind.js';

export interface OriginRequestPolicySettings extends PolicyBase {
  headers: NameChoice;
  queryStrings: NameChoice;
  cookies: NameChoice;
}

const NONE = 'none';

function toSettings(config: OriginRequestPolicyConfig): OriginRequestPolicySettings {
  return {
    name: config.Name ?? '',
    description: config.Comment ?? '',
    headers: {
      behavior: config.HeadersConfig?.HeaderBehavior ?? NONE,
      names: config.HeadersConfig?.Headers?.Items ?? [],
    },
    queryStrings: {
      behavior: config.QueryStringsConfig?.QueryStringBehavior ?? NONE,
      names: config.QueryStringsConfig?.QueryStrings?.Items ?? [],
    },
    cookies: {
      behavior: config.CookiesConfig?.CookieBehavior ?? NONE,
      names: config.CookiesConfig?.Cookies?.Items ?? [],
    },
  };
}

function applySettings(
  stored: OriginRequestPolicyConfig,
  settings: OriginRequestPolicySettings,
): OriginRequestPolicyConfig {
  const next: OriginRequestPolicyConfig = { ...stored };
  const { headers, queryStrings, cookies } = settings;
  forChangedFields(toSettings(stored), settings, {
    name: () => (next.Name = settings.name),
    description: () => (next.Comment = settings.description),
    headers: () => {
      next.HeadersConfig = {
        HeaderBehavior: headers.behavior as OriginRequestPolicyHeadersConfig['HeaderBehavior'],
        ...(headers.names.length > 0 && { Headers: toItemList(headers.names) }),
      };
    },
    queryStrings: () => {
      next.QueryStringsConfig = {
        QueryStringBehavior:
          queryStrings.behavior as OriginRequestPolicyQueryStringsConfig['QueryStringBehavior'],
        ...(queryStrings.names.length > 0 && { QueryStrings: toItemList(queryStrings.names) }),
      };
    },
    cookies: () => {
      next.CookiesConfig = {
        CookieBehavior: cookies.behavior as OriginRequestPolicyCookiesConfig['CookieBehavior'],
        ...(cookies.names.length > 0 && { Cookies: toItemList(cookies.names) }),
      };
    },
  });
  return next;
}

function toAnswer(
  policy: OriginRequestPolicy | undefined,
): PolicyAnswer<OriginRequestPolicyConfig> {
  return {
    Id: policy?.Id,
    LastModifiedTime: policy?.LastModifiedTime,
    config: policy?.OriginRequestPolicyConfig,
  };
}

export const originRequestPolicyKind: PolicyKind<
  OriginRequestPolicyConfig,
  OriginRequestPolicySettings
> = {
  subject: 'The origin request policy',
  member: 'OriginRequestPolicyId',
  emptyConfig: {
    Name: '',
    Comment: '',
    HeadersConfig: { HeaderBehavior: NONE },
    QueryStringsConfig: { QueryStringBehavior: NONE },
    CookiesConfig: { CookieBehavior: NONE },
  },
  listPage: async (client, Marker) => {
    const { OriginRequestPolicyList: list } = await client.send(
      new ListOriginRequestPoliciesCommand({ Marker }),
    );
    return {
      Items: (list?.Items ?? []).map(({ Type, OriginRequestPolicy: policy }) => ({
        type: Type,
        policy: toAnswer(policy),
      })),
      NextMarker: list?.NextMarker,
    };
  },
  read: async (client, Id) => {
    const { OriginRequestPolicy: policy, ETag } = await client.send(
      new GetOriginRequestPolicyCommand({ Id }),
    );
    return { policy: toAnswer(policy), eTag: ETag };
  },
  create: async (client, config) => {
    const { OriginRequestPolicy: policy } = await client.send(
      new CreateOriginRequestPolicyCommand({ OriginRequestPolicyConfig: config }),
    );
    return policy?.Id;
  },
  update: (client, Id, IfMatch, config) =>
    client.send(
      new UpdateOriginRequestPolicyCommand({ Id, IfMatch, OriginRequestPolicyConfig: config }),
    ),
  remove: (client, Id, IfMatch) =>
    client.send(new DeleteOriginRequestPolicyCommand({ Id, IfMatch })),
  toSettings,
  applySettings,
};
