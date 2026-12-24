import { isIP } from 'node:net';
import { z } from 'zod';
import {
  PEM_MESSAGES,
  reencodedPemField,
  toCertificateChainPem,
  toCertificatePem,
  isKeyOfCertificate,
  toPrivateKeyPem,
} from '../../shared/pem.js';
import { portSchema, TAG_TEXT_MESSAGE, TAG_TEXT_PATTERN } from './load-balancing-schemas.js';

// The limits of CreateListener, CreateRule and ImportCertificate
const MAX_TARGET_GROUPS_PER_ACTION = 5;
const MAX_WEIGHT = 999;
const MAX_STICKINESS_SECONDS = 604_800;
const MAX_REDIRECT_PART_LENGTH = 128;
const MAX_MESSAGE_BODY_LENGTH = 1024;
const MAX_CONDITION_VALUES = 5;
const MAX_CONDITION_VALUE_LENGTH = 128;
const MAX_HEADER_NAME_LENGTH = 40;
const MAX_METHOD_LENGTH = 40;
const MAX_RULE_PRIORITY = 50_000;
const MAX_NAME_TAG_LENGTH = 256;
const MAX_CERTIFICATE_LENGTH = 32_768;
const MAX_PRIVATE_KEY_LENGTH = 5120;
const MAX_CERTIFICATE_CHAIN_LENGTH = 2_097_152;
const MAX_IPV4_PREFIX = 32;
const MAX_IPV6_PREFIX = 128;

/** The listeners that hold a certificate. */
export const SECURE_PROTOCOLS: readonly string[] = ['HTTPS', 'TLS'];

const PORT_PLACEHOLDER = '#{port}';
const CONTENT_TYPES = [
  'text/plain',
  'text/css',
  'text/html',
  'application/javascript',
  'application/json',
] as const;
/** Each of these conditions fits a rule once; header and query string conditions repeat. */
const SINGLE_CONDITIONS = ['path-pattern', 'host-header', 'http-request-method', 'source-ip'];

export const targetGroupArnSchema = z
  .string()
  .startsWith('arn:', 'Expected a target group ARN')
  .includes(':targetgroup/', { message: 'Expected a target group ARN' });

const forwardActionSchema = z.object({
  type: z.literal('forward'),
  targetGroups: z
    .array(
      z.object({
        arn: targetGroupArnSchema,
        weight: z.number().int().min(0).max(MAX_WEIGHT).optional(),
      }),
    )
    .min(1, 'Choose at least one target group')
    .max(MAX_TARGET_GROUPS_PER_ACTION)
    .refine((groups) => new Set(groups.map((group) => group.arn)).size === groups.length, {
      message: 'Choose each target group once',
    }),
  stickinessSeconds: z.number().int().min(1).max(MAX_STICKINESS_SECONDS).optional(),
});

function isRedirectPort(port: string): boolean {
  return port === PORT_PLACEHOLDER || portSchema.safeParse(Number(port)).success;
}

const redirectActionSchema = z.object({
  type: z.literal('redirect'),
  protocol: z.enum(['HTTP', 'HTTPS', '#{protocol}']),
  host: z.string().min(1).max(MAX_REDIRECT_PART_LENGTH),
  port: z.string().refine(isRedirectPort, 'Expected a port from 1 to 65535 or #{port}'),
  path: z.string().startsWith('/', 'The path must begin with /').max(MAX_REDIRECT_PART_LENGTH),
  query: z.string().max(MAX_REDIRECT_PART_LENGTH),
  statusCode: z.enum(['HTTP_301', 'HTTP_302']),
});

const fixedResponseActionSchema = z.object({
  type: z.literal('fixed-response'),
  statusCode: z.string().regex(/^[245]\d\d$/, 'Expected a 2XX, 4XX or 5XX response code'),
  contentType: z.enum(CONTENT_TYPES).optional(),
  messageBody: z.string().max(MAX_MESSAGE_BODY_LENGTH).optional(),
});

export const listenerActionSchema = z.discriminatedUnion('type', [
  forwardActionSchema,
  redirectActionSchema,
  fixedResponseActionSchema,
]);

export const certificateArnSchema = z
  .string()
  .startsWith('arn:', 'Expected a certificate ARN')
  .includes(':certificate/', { message: 'Expected an ACM certificate ARN' });

/** The shared message speaks of a file, and this key is typed in. */
const TYPED_PRIVATE_KEY_MESSAGE =
  'Enter one unencrypted PEM private key, from -----BEGIN PRIVATE KEY----- to -----END PRIVATE KEY-----.';

/** A certificate typed in the form. Every block is parsed and re-encoded, see shared/pem.ts. */
export const importedCertificateSchema = z
  .object({
    privateKey: reencodedPemField(
      toPrivateKeyPem,
      TYPED_PRIVATE_KEY_MESSAGE,
      MAX_PRIVATE_KEY_LENGTH,
    ),
    certificateBody: reencodedPemField(
      toCertificatePem,
      PEM_MESSAGES.certificate,
      MAX_CERTIFICATE_LENGTH,
    ),
    certificateChain: reencodedPemField(
      toCertificateChainPem,
      PEM_MESSAGES.certificateChain,
      MAX_CERTIFICATE_CHAIN_LENGTH,
    ).optional(),
  })
  .refine((input) => isKeyOfCertificate(input.privateKey, input.certificateBody), {
    message: 'The private key does not belong to the certificate.',
    path: ['privateKey'],
  });

/** Where a secure listener gets its certificate; the refinement below allows only one source. */
export const certificateSourceShape = {
  certificateArn: certificateArnSchema.optional(),
  importedCertificate: importedCertificateSchema.optional(),
};

interface CertificateChoice {
  certificateArn?: string;
  importedCertificate?: unknown;
}

function hasTwoCertificates(input: CertificateChoice): boolean {
  return input.certificateArn !== undefined && input.importedCertificate !== undefined;
}

export function hasOneCertificate(input: CertificateChoice): boolean {
  return (input.certificateArn === undefined) !== (input.importedCertificate === undefined);
}

const mutualAuthenticationSchema = z.discriminatedUnion('mode', [
  z.object({ mode: z.literal('off') }),
  z.object({ mode: z.literal('passthrough') }),
  z.object({
    mode: z.literal('verify'),
    trustStoreArn: z.string().includes(':truststore/', { message: 'Expected a trust store ARN' }),
    ignoreClientCertificateExpiry: z.boolean().default(false),
    advertiseTrustStoreCaNames: z.boolean().default(false),
  }),
]);

const listenerShape = {
  /** Left out for a Gateway Load Balancer, whose listener takes every IP packet. */
  protocol: z.enum(['HTTP', 'HTTPS', 'TCP', 'UDP', 'TCP_UDP', 'TLS']).optional(),
  port: portSchema.optional(),
  action: listenerActionSchema,
  sslPolicy: z
    .string()
    .regex(/^[A-Za-z0-9-]+$/, 'Expected a security policy name')
    .optional(),
  ...certificateSourceShape,
  mutualAuthentication: mutualAuthenticationSchema.optional(),
  alpnPolicy: z
    .enum(['None', 'HTTP1Only', 'HTTP2Only', 'HTTP2Optional', 'HTTP2Preferred'])
    .optional(),
};

export const listenerSchema = z.object(listenerShape).superRefine((listener, context) => {
  const isSecure = SECURE_PROTOCOLS.includes(listener.protocol ?? '');
  if (isSecure && !hasOneCertificate(listener)) {
    context.addIssue({
      code: 'custom',
      path: ['certificateArn'],
      message: 'Choose or import one certificate',
    });
  }
  if (!isSecure && (listener.certificateArn || listener.importedCertificate)) {
    context.addIssue({
      code: 'custom',
      path: ['protocol'],
      message: 'Only an HTTPS or TLS listener has a certificate',
    });
  }
});

/** An edit sends what it changes. Another protocol comes with everything that it needs. */
export const listenerChangesSchema = z
  .object(listenerShape)
  .partial()
  .superRefine((changes, context) => {
    const isSecure = SECURE_PROTOCOLS.includes(changes.protocol ?? '');
    if (isSecure ? !hasOneCertificate(changes) : hasTwoCertificates(changes)) {
      context.addIssue({
        code: 'custom',
        path: ['certificateArn'],
        message: 'Choose or import one certificate',
      });
    }
  });

export const listenerCertificateSchema = z
  .object(certificateSourceShape)
  .refine(hasOneCertificate, 'Choose or import one certificate');

export const removeCertificatesSchema = z.object({
  certificateArns: z.array(certificateArnSchema).min(1, 'Choose at least one certificate'),
});

function isCidr(value: string): boolean {
  const [address = '', prefix = '', ...rest] = value.split('/');
  const maxPrefix = isIP(address) === 6 ? MAX_IPV6_PREFIX : MAX_IPV4_PREFIX;
  return (
    rest.length === 0 && isIP(address) !== 0 && /^\d+$/.test(prefix) && Number(prefix) <= maxPrefix
  );
}

function conditionValues(value: z.ZodString) {
  return z.array(value.min(1)).min(1).max(MAX_CONDITION_VALUES);
}

const conditionText = z.string().max(MAX_CONDITION_VALUE_LENGTH);

const ruleConditionSchema = z.discriminatedUnion('field', [
  z.object({
    field: z.enum(['path-pattern', 'host-header']),
    values: conditionValues(conditionText),
    isRegex: z.boolean().optional(),
  }),
  z.object({
    field: z.literal('http-request-method'),
    values: conditionValues(
      z
        .string()
        .max(MAX_METHOD_LENGTH)
        .regex(/^[A-Z_-]+$/, 'Use capital letters, - and _'),
    ),
  }),
  z.object({
    field: z.literal('source-ip'),
    values: z
      .array(z.string().refine(isCidr, 'Expected a CIDR block such as 192.0.2.0/24'))
      .min(1)
      .max(MAX_CONDITION_VALUES),
  }),
  z.object({
    field: z.literal('http-header'),
    headerName: z
      .string()
      .max(MAX_HEADER_NAME_LENGTH)
      .regex(/^[!#$%&'*+.^_`|~0-9A-Za-z-]+$/, 'Expected an HTTP header name'),
    values: conditionValues(conditionText),
    isRegex: z.boolean().optional(),
  }),
  z.object({
    field: z.literal('query-string'),
    queryStrings: z
      .array(
        z.object({
          key: z.string().max(MAX_CONDITION_VALUE_LENGTH).optional(),
          value: conditionText.min(1),
        }),
      )
      .min(1)
      .max(MAX_CONDITION_VALUES),
  }),
]);

type RuleConditionBody = z.infer<typeof ruleConditionSchema>;

function countValues(condition: RuleConditionBody): number {
  return condition.field === 'query-string'
    ? condition.queryStrings.length
    : condition.values.length;
}

const prioritySchema = z.number().int().min(1).max(MAX_RULE_PRIORITY);

export const ruleSchema = z.object({
  name: z.string().max(MAX_NAME_TAG_LENGTH).regex(TAG_TEXT_PATTERN, TAG_TEXT_MESSAGE).optional(),
  priority: prioritySchema,
  conditions: z
    .array(ruleConditionSchema)
    .min(1, 'Add at least one condition')
    .refine(
      (conditions) =>
        conditions.reduce((total, condition) => total + countValues(condition), 0) <=
        MAX_CONDITION_VALUES,
      `A rule can have up to ${MAX_CONDITION_VALUES} condition values`,
    )
    .refine(
      (conditions) =>
        SINGLE_CONDITIONS.every(
          (field) => conditions.filter((condition) => condition.field === field).length <= 1,
        ),
      'A rule can have one path, host header, request method and source IP condition',
    ),
  action: listenerActionSchema,
});

export const rulePrioritiesSchema = z.object({
  priorities: z
    .array(
      z.object({
        ruleId: z.string().regex(/^[0-9a-f]+$/, 'Expected a rule ID'),
        priority: prioritySchema,
      }),
    )
    .min(1)
    .refine(
      (priorities) =>
        new Set(priorities.map(({ priority }) => priority)).size === priorities.length,
      'Give every rule its own priority',
    ),
});
