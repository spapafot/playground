import { z } from 'zod';

const MAX_DESCRIPTION_LENGTH = 128;
const MAX_ID_LENGTH = 128;
const MAX_PATH_LENGTH = 255;
const MAX_OAC_NAME_LENGTH = 64;
const MAX_OAC_DESCRIPTION_LENGTH = 256;
const MAX_PORT = 65_535;
const MIN_ERROR_CODE = 400;
const MAX_ERROR_CODE = 599;
const MAX_TAG_KEY_LENGTH = 128;
const MAX_TAG_VALUE_LENGTH = 256;
const GROUP_MEMBERS = 2;

// The emulator saves these without a check. A request then fails, or never matches.
const DOMAIN_PATTERN = /^[A-Za-z0-9_](?:[A-Za-z0-9._-]*[A-Za-z0-9])?(?::\d{1,5})?$/;
const ORIGIN_PATH_PATTERN = /^(?:\/\S*[^\s/])?$/;
const PATH_PATTERN = /^[A-Za-z0-9_\-.*$/~"'@:+&?]+$/;

/** Every field has a value or null, as the page got it from the API. */
export const settingsFields = {
  description: z.string().max(MAX_DESCRIPTION_LENGTH),
  aliases: z.array(z.string().min(1)),
  certificateArn: z.string().min(1).nullable(),
  minimumProtocolVersion: z.string().min(1).nullable(),
  httpVersion: z.enum(['http1.1', 'http2', 'http3', 'http2and3']),
  defaultRootObject: z
    .string()
    .max(MAX_PATH_LENGTH)
    .refine((path) => !path.startsWith('/'), 'Enter the object without a slash at the start'),
  priceClass: z.enum(['PriceClass_All', 'PriceClass_200', 'PriceClass_100', 'None']),
  isIpv6Enabled: z.boolean(),
};

const port = z.int().min(1).max(MAX_PORT).nullable();

export const originFields = {
  id: z.string().min(1).max(MAX_ID_LENGTH),
  kind: z.enum(['s3', 'custom', 'vpc']),
  domainName: z.string().regex(DOMAIN_PATTERN, 'Enter a domain name without a protocol or path'),
  path: z
    .string()
    .max(MAX_PATH_LENGTH)
    .regex(ORIGIN_PATH_PATTERN, 'Enter a path that starts with a slash and has none at its end'),
  originAccessControlId: z.string().min(1).nullable(),
  originAccessIdentity: z.string().min(1).nullable(),
  customHeaders: z.array(z.object({ name: z.string().min(1), value: z.string() })),
  shieldRegion: z.string().min(1).nullable(),
  connectionAttempts: z.int(),
  connectionTimeout: z.int(),
  responseTimeout: z.int(),
  responseCompletionTimeout: z.int().nullable(),
  protocolPolicy: z.enum(['http-only', 'https-only', 'match-viewer']).nullable(),
  httpPort: port,
  httpsPort: port,
  sslProtocols: z.array(z.enum(['SSLv3', 'TLSv1', 'TLSv1.1', 'TLSv1.2'])),
  keepAliveTimeout: z.int().nullable(),
  ipAddressType: z.enum(['ipv4', 'ipv6', 'dualstack']).nullable(),
  httpVersion: z.enum(['http1.1', 'http2']).nullable(),
};

export const originGroupFields = {
  id: z.string().min(1).max(MAX_ID_LENGTH),
  originIds: z
    .array(z.string().min(1))
    .length(GROUP_MEMBERS, 'Choose two origins')
    .refine((ids) => new Set(ids).size === ids.length, 'Choose two different origins'),
  statusCodes: z.array(z.int()).min(1, 'Choose a status code'),
};

const MAX_FUNCTION_NAME_LENGTH = 64;
const MAX_FUNCTION_CODE_BYTES = 10_240;

export const functionDetailFields = {
  description: z.string().max(MAX_DESCRIPTION_LENGTH),
  runtime: z.enum(['cloudfront-js-1.0', 'cloudfront-js-2.0']),
};

export const newFunctionSchema = z.object({
  name: z
    .string()
    .max(MAX_FUNCTION_NAME_LENGTH)
    .regex(/^[A-Za-z0-9_-]+$/, 'Use only letters, numbers, hyphens and underscores'),
  ...functionDetailFields,
  tags: z.lazy(() => tagsSchema),
});

export const functionCodeSchema = z
  .string()
  .min(1, 'Enter the code of the function')
  // The emulator answers with no message of its own when it is longer
  .refine(
    (code) => Buffer.byteLength(code) <= MAX_FUNCTION_CODE_BYTES,
    'The code can have up to 10 KB',
  );

const names = z.array(z.string().min(1));
const seconds = z.int().min(0);

const legacyCacheSchema = z.object({
  headers: names,
  queryStrings: z.enum(['none', 'all', 'some']),
  queryStringNames: names,
  cookies: z.enum(['none', 'all', 'whitelist']),
  cookieNames: names,
  minTtl: seconds,
  defaultTtl: seconds,
  maxTtl: seconds,
});

export const pathPatternSchema = z
  .string()
  .max(MAX_PATH_LENGTH)
  .regex(PATH_PATTERN, 'Enter a path pattern such as /images/*.jpg, without blanks');

const edgeFunctionSchema = z
  .object({
    kind: z.enum(['cloudfront-function', 'lambda']),
    arn: z.string().min(1),
    includesBody: z.boolean(),
  })
  .nullable();

export const behaviorFields = {
  pathPattern: pathPatternSchema.nullable(),
  targetOriginId: z.string().min(1),
  isCompressed: z.boolean(),
  viewerProtocolPolicy: z.enum(['allow-all', 'redirect-to-https', 'https-only']),
  allowedMethods: names,
  cachedMethods: names,
  cachePolicyId: z.string().min(1).nullable(),
  originRequestPolicyId: z.string().min(1).nullable(),
  responseHeadersPolicyId: z.string().min(1).nullable(),
  legacyCache: legacyCacheSchema.nullable(),
  isSmoothStreaming: z.boolean(),
  trustedKeyGroupIds: names,
  trustedSigners: names,
  viewerRequestFunction: edgeFunctionSchema,
  viewerResponseFunction: edgeFunctionSchema,
  originRequestFunction: edgeFunctionSchema,
  originResponseFunction: edgeFunctionSchema,
};

export const errorResponseFields = {
  errorCode: z.int().min(MIN_ERROR_CODE).max(MAX_ERROR_CODE),
  minTtl: seconds,
  pagePath: z.string().startsWith('/', 'Enter a path that starts with a slash').nullable(),
  responseCode: z.string().min(1).nullable(),
};

export const originAccessFields = {
  name: z.string().min(1).max(MAX_OAC_NAME_LENGTH),
  description: z.string().max(MAX_OAC_DESCRIPTION_LENGTH),
  originType: z.enum(['s3', 'lambda']),
  signingBehavior: z.enum(['always', 'never', 'no-override']),
  signingProtocol: z.enum(['sigv4', 'sigv4a']),
};

export const tagsSchema = z.record(
  z.string().min(1).max(MAX_TAG_KEY_LENGTH),
  z.string().max(MAX_TAG_VALUE_LENGTH),
);

/** What a form was opened with. The API answered it, so its values need no check. */
export function loadedSchema<Fields extends z.ZodRawShape>(fields: Fields) {
  const members = Object.keys(fields).map((field) => [field, z.unknown()]);
  return z.object(Object.fromEntries(members)) as unknown as z.ZodType<
    z.output<z.ZodObject<Fields>>
  >;
}
