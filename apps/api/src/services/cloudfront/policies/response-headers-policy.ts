import {
  CreateResponseHeadersPolicyCommand,
  DeleteResponseHeadersPolicyCommand,
  type FrameOptionsList,
  GetResponseHeadersPolicyCommand,
  ListResponseHeadersPoliciesCommand,
  type ReferrerPolicyList,
  type ResponseHeadersPolicy,
  type ResponseHeadersPolicyAccessControlAllowMethodsValues,
  type ResponseHeadersPolicyConfig,
  type ResponseHeadersPolicyCorsConfig,
  type ResponseHeadersPolicySecurityHeadersConfig,
  UpdateResponseHeadersPolicyCommand,
} from '@aws-sdk/client-cloudfront';
import { assertCustomHeaders, assertHeaderValues } from '../header-values.js';
import { forChangedFields } from '../merge-changes.js';
import type { PolicyAnswer, PolicyBase, PolicyKind } from './policy-kind.js';

/** Whether the header of the policy replaces one that the origin sends. */
interface Override {
  overridesOrigin: boolean;
}

export interface CorsSettings extends Override {
  /** ["*"] for all, as in the two lists of headers below. */
  allowedOrigins: string[];
  allowedHeaders: string[];
  /** ["ALL"] for all. */
  allowedMethods: string[];
  exposedHeaders: string[];
  maxAge: number | null;
  allowsCredentials: boolean;
}

export interface CustomHeaderSettings extends Override {
  name: string;
  value: string;
}

export interface ResponseHeadersPolicySettings extends PolicyBase {
  /** Null, here and below, when the policy doesn't send the header. */
  cors: CorsSettings | null;
  strictTransportSecurity:
    (Override & { maxAge: number; includesSubdomains: boolean; isPreloaded: boolean }) | null;
  contentTypeOptions: Override | null;
  frameOptions: (Override & { option: string }) | null;
  xssProtection:
    (Override & { isEnabled: boolean; blocks: boolean; reportUri: string | null }) | null;
  referrerPolicy: (Override & { policy: string }) | null;
  contentSecurityPolicy: (Override & { policy: string }) | null;
  customHeaders: CustomHeaderSettings[];
  removedHeaders: string[];
  serverTiming: { isEnabled: boolean; samplingRate: number | null };
}

/** CloudFront wants the items here also when there are none. */
function toFullList<Item>(items: readonly Item[]): { Quantity: number; Items: Item[] } {
  return { Quantity: items.length, Items: [...items] };
}

function toCors(config: ResponseHeadersPolicyCorsConfig | undefined): CorsSettings | null {
  if (!config) return null;
  return {
    allowedOrigins: config.AccessControlAllowOrigins?.Items ?? [],
    allowedHeaders: config.AccessControlAllowHeaders?.Items ?? [],
    allowedMethods: config.AccessControlAllowMethods?.Items ?? [],
    exposedHeaders: config.AccessControlExposeHeaders?.Items ?? [],
    maxAge: config.AccessControlMaxAgeSec ?? null,
    allowsCredentials: config.AccessControlAllowCredentials ?? false,
    overridesOrigin: config.OriginOverride ?? false,
  };
}

function toCorsConfig(
  cors: CorsSettings,
  before: CorsSettings | null,
): ResponseHeadersPolicyCorsConfig {
  assertHeaderValues('Access-Control-Allow-Origin', cors.allowedOrigins, before?.allowedOrigins);
  assertHeaderValues('Access-Control-Allow-Headers', cors.allowedHeaders, before?.allowedHeaders);
  assertHeaderValues('Access-Control-Expose-Headers', cors.exposedHeaders, before?.exposedHeaders);
  return {
    AccessControlAllowOrigins: toFullList(cors.allowedOrigins),
    AccessControlAllowHeaders: toFullList(cors.allowedHeaders),
    AccessControlAllowMethods: toFullList(
      cors.allowedMethods as ResponseHeadersPolicyAccessControlAllowMethodsValues[],
    ),
    AccessControlAllowCredentials: cors.allowsCredentials,
    ...(cors.exposedHeaders.length > 0 && {
      AccessControlExposeHeaders: toFullList(cors.exposedHeaders),
    }),
    ...(cors.maxAge !== null && { AccessControlMaxAgeSec: cors.maxAge }),
    OriginOverride: cors.overridesOrigin,
  };
}

function toSecurityHeaders(security: ResponseHeadersPolicySecurityHeadersConfig | undefined) {
  const {
    StrictTransportSecurity: transport,
    ContentTypeOptions: contentType,
    FrameOptions: frame,
    XSSProtection: xss,
    ReferrerPolicy: referrer,
    ContentSecurityPolicy: content,
  } = security ?? {};
  return {
    strictTransportSecurity: transport
      ? {
          maxAge: transport.AccessControlMaxAgeSec ?? 0,
          includesSubdomains: transport.IncludeSubdomains ?? false,
          isPreloaded: transport.Preload ?? false,
          overridesOrigin: transport.Override ?? false,
        }
      : null,
    contentTypeOptions: contentType ? { overridesOrigin: contentType.Override ?? false } : null,
    frameOptions: frame
      ? { option: frame.FrameOption ?? '', overridesOrigin: frame.Override ?? false }
      : null,
    xssProtection: xss
      ? {
          isEnabled: xss.Protection ?? false,
          blocks: xss.ModeBlock ?? false,
          reportUri: xss.ReportUri ?? null,
          overridesOrigin: xss.Override ?? false,
        }
      : null,
    referrerPolicy: referrer
      ? { policy: referrer.ReferrerPolicy ?? '', overridesOrigin: referrer.Override ?? false }
      : null,
    contentSecurityPolicy: content
      ? { policy: content.ContentSecurityPolicy ?? '', overridesOrigin: content.Override ?? false }
      : null,
  };
}

function toSettings(config: ResponseHeadersPolicyConfig): ResponseHeadersPolicySettings {
  return {
    name: config.Name ?? '',
    description: config.Comment ?? '',
    cors: toCors(config.CorsConfig),
    ...toSecurityHeaders(config.SecurityHeadersConfig),
    customHeaders: (config.CustomHeadersConfig?.Items ?? []).map((header) => ({
      name: header.Header ?? '',
      value: header.Value ?? '',
      overridesOrigin: header.Override ?? false,
    })),
    removedHeaders: (config.RemoveHeadersConfig?.Items ?? []).map((header) => header.Header ?? ''),
    serverTiming: {
      isEnabled: config.ServerTimingHeadersConfig?.Enabled ?? false,
      samplingRate: config.ServerTimingHeadersConfig?.SamplingRate ?? null,
    },
  };
}

function applySecurityHeaders(
  stored: ResponseHeadersPolicyConfig,
  settings: ResponseHeadersPolicySettings,
): ResponseHeadersPolicySecurityHeadersConfig {
  const next = { ...stored.SecurityHeadersConfig };
  const {
    strictTransportSecurity: transport,
    contentTypeOptions: contentType,
    frameOptions: frame,
    xssProtection: xss,
    referrerPolicy: referrer,
    contentSecurityPolicy: content,
  } = settings;
  const before = toSettings(stored);
  forChangedFields(before, settings, {
    strictTransportSecurity: () =>
      (next.StrictTransportSecurity = transport
        ? {
            Override: transport.overridesOrigin,
            AccessControlMaxAgeSec: transport.maxAge,
            IncludeSubdomains: transport.includesSubdomains,
            Preload: transport.isPreloaded,
          }
        : undefined),
    contentTypeOptions: () =>
      (next.ContentTypeOptions = contentType
        ? { Override: contentType.overridesOrigin }
        : undefined),
    frameOptions: () =>
      (next.FrameOptions = frame
        ? { Override: frame.overridesOrigin, FrameOption: frame.option as FrameOptionsList }
        : undefined),
    xssProtection: () => {
      assertHeaderValues(
        'X-XSS-Protection',
        [xss?.reportUri ?? ''],
        [before.xssProtection?.reportUri ?? ''],
      );
      next.XSSProtection = xss
        ? {
            Override: xss.overridesOrigin,
            Protection: xss.isEnabled,
            ModeBlock: xss.blocks,
            ...(xss.reportUri && { ReportUri: xss.reportUri }),
          }
        : undefined;
    },
    referrerPolicy: () =>
      (next.ReferrerPolicy = referrer
        ? {
            Override: referrer.overridesOrigin,
            ReferrerPolicy: referrer.policy as ReferrerPolicyList,
          }
        : undefined),
    contentSecurityPolicy: () => {
      assertHeaderValues(
        'Content-Security-Policy',
        [content?.policy ?? ''],
        [before.contentSecurityPolicy?.policy ?? ''],
      );
      next.ContentSecurityPolicy = content
        ? { Override: content.overridesOrigin, ContentSecurityPolicy: content.policy }
        : undefined;
    },
  });
  return next;
}

function applySettings(
  stored: ResponseHeadersPolicyConfig,
  settings: ResponseHeadersPolicySettings,
): ResponseHeadersPolicyConfig {
  const next: ResponseHeadersPolicyConfig = { ...stored };
  const { cors, customHeaders, removedHeaders, serverTiming } = settings;
  const setSecurityHeaders = () => {
    next.SecurityHeadersConfig = applySecurityHeaders(stored, settings);
  };
  const before = toSettings(stored);
  forChangedFields(before, settings, {
    name: () => (next.Name = settings.name),
    description: () => (next.Comment = settings.description),
    cors: () => (next.CorsConfig = cors ? toCorsConfig(cors, before.cors) : undefined),
    strictTransportSecurity: setSecurityHeaders,
    contentTypeOptions: setSecurityHeaders,
    frameOptions: setSecurityHeaders,
    xssProtection: setSecurityHeaders,
    referrerPolicy: setSecurityHeaders,
    contentSecurityPolicy: setSecurityHeaders,
    customHeaders: () => {
      assertCustomHeaders(customHeaders, before.customHeaders);
      next.CustomHeadersConfig = toFullList(
        customHeaders.map(({ name, value, overridesOrigin }) => ({
          Header: name,
          Value: value,
          Override: overridesOrigin,
        })),
      );
    },
    removedHeaders: () =>
      (next.RemoveHeadersConfig = toFullList(removedHeaders.map((name) => ({ Header: name })))),
    serverTiming: () =>
      (next.ServerTimingHeadersConfig = {
        Enabled: serverTiming.isEnabled,
        ...(serverTiming.samplingRate !== null && { SamplingRate: serverTiming.samplingRate }),
      }),
  });
  return next;
}

/**
 * CloudFront answers an empty member for every security header that the policy doesn't have, and
 * refuses the same when it gets it back.
 */
function withoutEmptyHeaders(
  config: ResponseHeadersPolicyConfig | undefined,
): ResponseHeadersPolicyConfig | undefined {
  if (!config?.SecurityHeadersConfig) return config;
  const sent = Object.entries(config.SecurityHeadersConfig).filter(
    ([, header]) => header && Object.keys(header).length > 0,
  );
  return { ...config, SecurityHeadersConfig: Object.fromEntries(sent) };
}

function toAnswer(
  policy: ResponseHeadersPolicy | undefined,
): PolicyAnswer<ResponseHeadersPolicyConfig> {
  return {
    Id: policy?.Id,
    LastModifiedTime: policy?.LastModifiedTime,
    config: withoutEmptyHeaders(policy?.ResponseHeadersPolicyConfig),
  };
}

export const responseHeadersPolicyKind: PolicyKind<
  ResponseHeadersPolicyConfig,
  ResponseHeadersPolicySettings
> = {
  subject: 'The response headers policy',
  member: 'ResponseHeadersPolicyId',
  emptyConfig: { Name: '', Comment: '' },
  listPage: async (client, Marker) => {
    const { ResponseHeadersPolicyList: list } = await client.send(
      new ListResponseHeadersPoliciesCommand({ Marker }),
    );
    return {
      Items: (list?.Items ?? []).map(({ Type, ResponseHeadersPolicy: policy }) => ({
        type: Type,
        policy: toAnswer(policy),
      })),
      NextMarker: list?.NextMarker,
    };
  },
  read: async (client, Id) => {
    const { ResponseHeadersPolicy: policy, ETag } = await client.send(
      new GetResponseHeadersPolicyCommand({ Id }),
    );
    return { policy: toAnswer(policy), eTag: ETag };
  },
  create: async (client, config) => {
    const { ResponseHeadersPolicy: policy } = await client.send(
      new CreateResponseHeadersPolicyCommand({ ResponseHeadersPolicyConfig: config }),
    );
    return policy?.Id;
  },
  update: (client, Id, IfMatch, config) =>
    client.send(
      new UpdateResponseHeadersPolicyCommand({ Id, IfMatch, ResponseHeadersPolicyConfig: config }),
    ),
  remove: (client, Id, IfMatch) =>
    client.send(new DeleteResponseHeadersPolicyCommand({ Id, IfMatch })),
  toSettings,
  applySettings,
};
