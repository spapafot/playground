import { z } from 'zod';
import { resourceNameSchema, tagsInputSchema } from '../lightsail-schemas.js';
import { webAddressNameSchema } from '../web-addresses/web-address-name.js';

const MAX_PORT = 65_535;
// Playground's limits: AWS documents none for these
const MAX_HEALTH_CHECK_PATH_LENGTH = 1024;
const MAX_ATTACHED_INSTANCES = 50;
const MAX_CACHE_BEHAVIORS = 50;
const MAX_CACHE_PATH_LENGTH = 1024;
const MAX_ALLOW_LIST_LENGTH = 50;
const MAX_ALLOW_LIST_ITEM_LENGTH = 256;
const MAX_TLS_POLICY_NAME_LENGTH = 64;
// The emulator's range for SessionStickiness_LB_CookieDurationSeconds (one week)
export const MIN_COOKIE_DURATION_SECONDS = 1;
export const MAX_COOKIE_DURATION_SECONDS = 604_800;
// A certificate covers at most 10 domains: the primary plus 9 alternative names (AWS's rule)
const MAX_ALTERNATIVE_NAMES = 9;
const MAX_DOMAIN_NAME_LENGTH = 253;
// CloudFront's largest TTL is 100 years; the console's default maximum is one year
const MAX_TTL_SECONDS = 3_153_600_000;

// One year, the longest that Lightsail keeps an error in the cache
const MAX_ERROR_TTL_SECONDS = 31_536_000;

const MAX_WAF_TEXT_LENGTH = 1024;

/** A DNS name with at least two labels, optionally a wildcard first label (*.example.com). */
export const DOMAIN_NAME_PATTERN =
  /^(\*\.)?([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z][a-z0-9-]{0,61}[a-z0-9]$/i;
export const DOMAIN_NAME_MESSAGE = 'Use a domain name such as example.com or www.example.com';

/** The HTTP method sets UpdateDistribution accepts (the emulator lists them in its error). */
export const ALLOWED_HTTP_METHODS = [
  'GET,HEAD',
  'GET,HEAD,OPTIONS',
  'GET,HEAD,OPTIONS,PUT,PATCH,POST,DELETE',
] as const;
export const CACHED_HTTP_METHODS = ['GET,HEAD', 'GET,HEAD,OPTIONS'] as const;
export const CACHE_BEHAVIORS = ['cache', 'dont-cache'] as const;
export const FORWARD_OPTIONS = ['none', 'allow-list', 'all'] as const;
/** HeaderEnum of the SDK: the only headers a distribution can forward. */
export const FORWARDABLE_HEADERS = [
  'Accept',
  'Accept-Charset',
  'Accept-Datetime',
  'Accept-Encoding',
  'Accept-Language',
  'Authorization',
  'CloudFront-Forwarded-Proto',
  'CloudFront-Is-Desktop-Viewer',
  'CloudFront-Is-Mobile-Viewer',
  'CloudFront-Is-SmartTV-Viewer',
  'CloudFront-Is-Tablet-Viewer',
  'CloudFront-Viewer-Country',
  'Host',
  'Origin',
  'Referer',
] as const;
export const ORIGIN_IP_ADDRESS_TYPES = ['ipv4', 'dualstack', 'ipv6'] as const;
export const ORIGIN_PROTOCOL_POLICIES = ['http-only', 'https-only'] as const;
/** With IPv6 or without it, for a distribution or a load balancer. */
export const IP_ADDRESS_TYPES = ['dualstack', 'ipv4'] as const;

const instancePortSchema = z.number().int().min(1).max(MAX_PORT);

export const healthCheckPathSchema = z
  .string()
  .startsWith('/', 'Start the path with /')
  .max(MAX_HEALTH_CHECK_PATH_LENGTH)
  .regex(/^\S+$/, 'Use a path without spaces');

export const domainNameSchema = z
  .string()
  .trim()
  .max(MAX_DOMAIN_NAME_LENGTH)
  .regex(DOMAIN_NAME_PATTERN, DOMAIN_NAME_MESSAGE);

const alternativeNamesSchema = z
  .array(domainNameSchema)
  .max(MAX_ALTERNATIVE_NAMES)
  .default([])
  .refine((names) => new Set(names.map((name) => name.toLowerCase())).size === names.length, {
    message: 'Alternative domain names must be unique',
  });

export const createTlsCertificateSchema = z.object({
  certificateName: resourceNameSchema,
  domainName: domainNameSchema,
  alternativeNames: alternativeNamesSchema,
  tags: tagsInputSchema.default([]),
});

export const createLoadBalancerSchema = z.object({
  loadBalancerName: resourceNameSchema,
  instancePort: instancePortSchema,
  healthCheckPath: healthCheckPathSchema.default('/'),
  /** A certificate requested with the load balancer; it is ISSUED within a second. */
  certificate: createTlsCertificateSchema.omit({ tags: true }).optional(),
  ipAddressType: z.enum(IP_ADDRESS_TYPES).optional(),
  tags: tagsInputSchema.default([]),
});

export const instanceNamesSchema = z.object({
  instanceNames: z.array(resourceNameSchema).min(1).max(MAX_ATTACHED_INSTANCES),
});

export const loadBalancerAttributesSchema = z
  .object({
    healthCheckPath: healthCheckPathSchema.optional(),
    sessionStickinessEnabled: z.boolean().optional(),
    cookieDurationSeconds: z
      .number()
      .int()
      .min(MIN_COOKIE_DURATION_SECONDS)
      .max(MAX_COOKIE_DURATION_SECONDS)
      .optional(),
    httpsRedirectionEnabled: z.boolean().optional(),
    tlsPolicyName: z.string().min(1).max(MAX_TLS_POLICY_NAME_LENGTH).optional(),
    /** Session persistence with its cookie, as the form was opened with them. */
    loaded: z
      .object({
        sessionStickinessEnabled: z.boolean(),
        cookieDurationSeconds: z.number().nullable(),
      })
      .optional(),
  })
  .refine(
    (attributes) =>
      Object.entries(attributes).some(([key, value]) => key !== 'loaded' && value !== undefined),
    { message: 'Change at least one attribute' },
  );

export const deleteCertificateQuerySchema = z.object({
  force: z
    .enum(['true', 'false'])
    .default('false')
    .transform((value) => value === 'true'),
});

const allowListSchema = z.array(z.string().trim().min(1).max(MAX_ALLOW_LIST_ITEM_LENGTH));

const forwardedCookiesSchema = z.object({
  option: z.enum(FORWARD_OPTIONS),
  cookiesAllowList: allowListSchema.max(MAX_ALLOW_LIST_LENGTH).default([]),
});

const forwardedHeadersSchema = z.object({
  option: z.enum(FORWARD_OPTIONS),
  headersAllowList: z
    .array(z.enum(FORWARDABLE_HEADERS))
    .max(FORWARDABLE_HEADERS.length)
    .default([]),
});

const forwardedQueryStringsSchema = z.object({
  option: z.boolean(),
  queryStringsAllowList: allowListSchema.max(MAX_ALLOW_LIST_LENGTH).default([]),
});

const ttlSchema = z.number().int().min(0).max(MAX_TTL_SECONDS);

/** The settings of cached content. */
export const cacheSettingsSchema = z
  .object({
    defaultTTL: ttlSchema.optional(),
    minimumTTL: ttlSchema.optional(),
    maximumTTL: ttlSchema.optional(),
    allowedHTTPMethods: z.enum(ALLOWED_HTTP_METHODS).optional(),
    cachedHTTPMethods: z.enum(CACHED_HTTP_METHODS).optional(),
    forwardedCookies: forwardedCookiesSchema.optional(),
    forwardedHeaders: forwardedHeadersSchema.optional(),
    forwardedQueryStrings: forwardedQueryStringsSchema.optional(),
  })
  .superRefine((settings, issues) => {
    const { minimumTTL, defaultTTL, maximumTTL } = settings;
    if (minimumTTL !== undefined && defaultTTL !== undefined && defaultTTL < minimumTTL) {
      issues.addIssue({
        code: 'custom',
        path: ['defaultTTL'],
        message: 'The default TTL must be at least the minimum TTL',
      });
    }
    if (defaultTTL !== undefined && maximumTTL !== undefined && maximumTTL < defaultTTL) {
      issues.addIssue({
        code: 'custom',
        path: ['maximumTTL'],
        message: 'The maximum TTL must be at least the default TTL',
      });
    }
  });

const cacheBehaviorSchema = z.object({ behavior: z.enum(CACHE_BEHAVIORS) });

/** A per-path override: a directory (images/*), a file (index.html) or a type (*.css). */
const cacheBehaviorPerPathSchema = z.object({
  path: z
    .string()
    .trim()
    .min(1)
    .max(MAX_CACHE_PATH_LENGTH)
    .regex(/^\S+$/, 'Use a path without spaces'),
  behavior: z.enum(CACHE_BEHAVIORS),
});

const cacheBehaviorsSchema = z
  .array(cacheBehaviorPerPathSchema)
  .max(MAX_CACHE_BEHAVIORS)
  .refine((behaviors) => new Set(behaviors.map(({ path }) => path)).size === behaviors.length, {
    message: 'Each path can have one behavior',
  });

export const originSchema = z.object({
  /** An instance, a bucket, a load balancer or a container service of the account. */
  name: resourceNameSchema,
  /** The emulator's one Region when left out. */
  regionName: z.string().min(1).optional(),
  protocolPolicy: z.enum(ORIGIN_PROTOCOL_POLICIES).optional(),
  /** How the distribution connects to the origin. */
  ipAddressType: z.enum(ORIGIN_IP_ADDRESS_TYPES).optional(),
});

export const createDistributionSchema = z.object({
  distributionName: resourceNameSchema,
  origin: originSchema,
  defaultCacheBehavior: cacheBehaviorSchema,
  cacheBehaviorSettings: cacheSettingsSchema.optional(),
  cacheBehaviors: cacheBehaviorsSchema.default([]),
  bundleId: z.string().min(1),
  ipAddressType: z.enum(IP_ADDRESS_TYPES).optional(),
  /** A new web address to attach to the distribution. */
  webAddressName: webAddressNameSchema.optional(),
  /** WAF starts with no rule group. */
  isWafEnabled: z.boolean().optional(),
  tags: tagsInputSchema.default([]),
});

/** What the distribution's GET route answered when the form was opened. */
const loadedDistributionSchema = z.object({
  origin: z.looseObject({}).nullable().optional(),
  defaultCacheBehavior: z.looseObject({}).nullable().optional(),
  cacheBehaviorSettings: z.looseObject({}).nullable().optional(),
  cacheBehaviors: z.array(z.looseObject({})).optional(),
});

export const updateDistributionSchema = z
  .object({
    origin: originSchema.optional(),
    /** Sent with an origin that isn't a bucket when private origin access is on. */
    isPrivateAccessEnabled: z.literal(false).optional(),
    defaultCacheBehavior: cacheBehaviorSchema.optional(),
    /** With `loaded` only the settings to change: the others stay. Without it, all of them. */
    cacheBehaviorSettings: cacheSettingsSchema.optional(),
    cacheBehaviors: cacheBehaviorsSchema.optional(),
    isEnabled: z.boolean().optional(),
    loaded: loadedDistributionSchema.optional(),
  })
  .refine(
    ({ origin, defaultCacheBehavior, cacheBehaviorSettings, cacheBehaviors, isEnabled }) =>
      [origin, defaultCacheBehavior, cacheBehaviorSettings, cacheBehaviors, isEnabled].some(
        (change) => change !== undefined,
      ),
    { message: 'Change the origin, the cache behavior, the cache settings or isEnabled' },
  );

export const privateOriginAccessSchema = z.object({
  isEnabled: z.boolean(),
  /** The bucket that the page named. */
  loaded: z.object({ originName: z.string().nullable() }).optional(),
});

// The form offers those that Lightsail takes. A stored one stays as it is, whatever it says.
const MIN_ERROR_CODE = 400;
const MAX_ERROR_CODE = 599;

export const errorCodeParamSchema = z.object({ errorCode: z.coerce.number().int().min(0) });

const errorResponseSchema = z
  .object({
    errorCode: z.number().int().min(MIN_ERROR_CODE).max(MAX_ERROR_CODE),
    minimumTtl: z.number().int().min(0).max(MAX_ERROR_TTL_SECONDS),
    responsePagePath: z
      .string()
      .max(MAX_CACHE_PATH_LENGTH)
      .regex(/^\/\S*$/, 'Start the path with / and leave out spaces')
      .optional(),
    responseCode: z
      .string()
      .regex(/^[2-5]\d{2}$/, 'Use an HTTP status code')
      .optional(),
  })
  .refine(
    ({ responsePagePath, responseCode }) =>
      (responsePagePath === undefined) === (responseCode === undefined),
    { message: 'Send the response path and the response code together', path: ['responseCode'] },
  );

export const saveErrorResponseSchema = z.object({
  errorResponse: errorResponseSchema,
  /** The stored entry as the form was opened with it; null when there was none. */
  loaded: z.looseObject({}).nullable().optional(),
});

export const wafEnabledSchema = z.object({ isEnabled: z.boolean() });

// The form checks what Lightsail asks of these texts and codes. The emulator stores any, also
// settings with parts missing, and a stored one must not stop a change of another field.
const wafTextSchema = z.string().max(MAX_WAF_TEXT_LENGTH);
const wafPayloadTypeSchema = z.enum(['JSON', 'FORM_ENCODED']);
const statusCodesSchema = z.array(z.number().int().min(0));
const responseInspectionSchema = z.object({
  successCodes: statusCodesSchema,
  failureCodes: statusCodesSchema,
});

const loginSettingsSchema = z.object({
  loginPath: wafTextSchema.optional(),
  payloadType: wafPayloadTypeSchema.optional(),
  usernameField: wafTextSchema.optional(),
  passwordField: wafTextSchema.optional(),
  responseInspection: responseInspectionSchema.optional(),
});

const signUpSettingsSchema = z.object({
  registrationPagePath: wafTextSchema.optional(),
  creationPath: wafTextSchema.optional(),
  payloadType: wafPayloadTypeSchema.optional(),
  responseInspection: responseInspectionSchema.optional(),
});

/** The settings belong to the rule group in the address. Most rule groups have none. */
export const saveWafRuleGroupSchema = z.object({
  atpConfig: loginSettingsSchema.optional(),
  acfpConfig: signUpSettingsSchema.optional(),
  botControlConfig: z.object({ inspectionLevel: z.enum(['COMMON', 'TARGETED']) }).optional(),
  /** The stored rule group as the form was opened with it; null when it was off. */
  loaded: z.looseObject({}).nullable().optional(),
});

export const ipAddressTypeSchema = z.object({ ipAddressType: z.enum(IP_ADDRESS_TYPES) });

const ruleGroupNamesSchema = z.array(z.string().min(1)).min(1);

export const turnOffRuleGroupsSchema = z.object({ ruleGroups: ruleGroupNamesSchema });

export const distributionBundleSchema = z.object({
  bundleId: z.string().min(1),
  /** The protection that the new plan does not include, as the form named it. */
  wafToTurnOff: z.union([z.literal('all'), ruleGroupNamesSchema]).optional(),
  /** WAF as the page showed it. */
  loaded: z.object({ isWafEnabled: z.boolean(), ruleGroups: z.array(z.string()) }).optional(),
});

export const attachDistributionCertificateSchema = z.object({
  certificateName: resourceNameSchema,
});

export type PrivateOriginAccessInput = z.infer<typeof privateOriginAccessSchema>;
export type ErrorResponseInput = z.infer<typeof errorResponseSchema>;
export type SaveErrorResponseInput = z.infer<typeof saveErrorResponseSchema>;
export type SaveWafRuleGroupInput = z.infer<typeof saveWafRuleGroupSchema>;
export type DistributionBundleInput = z.infer<typeof distributionBundleSchema>;
export type IpAddressTypeInput = z.infer<typeof ipAddressTypeSchema>;
export type CreateTlsCertificateInput = z.infer<typeof createTlsCertificateSchema>;
export type CreateLoadBalancerInput = z.infer<typeof createLoadBalancerSchema>;
export type LoadBalancerAttributesInput = z.infer<typeof loadBalancerAttributesSchema>;
export type CacheSettingsInput = z.infer<typeof cacheSettingsSchema>;
export type CacheBehaviorPerPathInput = z.infer<typeof cacheBehaviorPerPathSchema>;
export type OriginInput = z.infer<typeof originSchema>;
export type CreateDistributionInput = z.infer<typeof createDistributionSchema>;
export type UpdateDistributionInput = z.infer<typeof updateDistributionSchema>;
