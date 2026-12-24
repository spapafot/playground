import { Hono } from 'hono';
import { z } from 'zod';
import { validate } from '../../../validation.js';
import { saveTagsSchema, tagsSchema } from '../common-schemas.js';
import type { ApiMappingsService } from './api-mappings-service.js';
import type { DomainKind } from './domain-name-mappers.js';
import type { DomainNamesService } from './domain-names-service.js';

const MAX_DOMAIN_NAME_LENGTH = 253;
const MAX_POLICY_LENGTH = 20_480;
const MAX_STAGE_NAME_LENGTH = 128;
const MAX_MAPPING_PATH_LENGTH = 1024;
// A host name of lower-case labels, optionally with a wildcard first label
const DOMAIN_NAME_PATTERN = /^(\*\.)?([a-z0-9]([a-z0-9-]*[a-z0-9])?\.)+[a-z]([a-z0-9-]*[a-z0-9])?$/;
const CERTIFICATE_ARN_PATTERN = /^arn:aws[a-z-]*:acm:[a-z0-9-]+:\d{12}:certificate\/[0-9a-f-]+$/;
const MAX_TRUSTSTORE_VERSION_LENGTH = 1024;
// An S3 object such as s3://bucket-name/truststore.pem
const TRUSTSTORE_URI_PATTERN = /^s3:\/\/[a-z0-9][a-z0-9.-]{1,61}[a-z0-9]\/\S+$/;
const PATH_CHARACTERS = "A-Za-z0-9$\\-_.+!*'()";
/** HTTP API mapping keys may have several segments; a REST base path has one. */
const MAPPING_PATH_PATTERNS: Record<DomainKind, RegExp> = {
  http: new RegExp(`^[${PATH_CHARACTERS}]+(/[${PATH_CHARACTERS}]+)*$`),
  rest: new RegExp(`^[${PATH_CHARACTERS},]+$`),
};
const MAPPING_PATH_MESSAGES: Record<DomainKind, string> = {
  http: "Use letters, numbers and $-_.+!*'(), with / between segments",
  rest: "Use one segment of letters, numbers and $-_.+!*'(),",
};

const certificateArn = z.string().regex(CERTIFICATE_ARN_PATTERN, 'Choose an ACM certificate');
const securityPolicy = z.enum(['TLS_1_0', 'TLS_1_2']);
const mutualTlsSchema = z.object({
  truststoreUri: z
    .string()
    .regex(TRUSTSTORE_URI_PATTERN, 'Enter an S3 URI such as s3://bucket-name/truststore.pem'),
  truststoreVersion: z.string().min(1).max(MAX_TRUSTSTORE_VERSION_LENGTH).optional(),
});
const OWNERSHIP_CERTIFICATE_RULE = {
  message: 'Mutual TLS needs an ownership verification certificate',
  path: ['ownershipVerificationCertificateArn'],
};

function hasOwnershipCertificate(input: {
  mutualTls?: unknown;
  ownershipVerificationCertificateArn?: string;
}): boolean {
  return !input.mutualTls || input.ownershipVerificationCertificateArn !== undefined;
}

function isJsonObject(text: string): boolean {
  try {
    const parsed: unknown = JSON.parse(text);
    return typeof parsed === 'object' && parsed !== null && !Array.isArray(parsed);
  } catch {
    return false;
  }
}

export const createDomainNameSchema = z
  .object({
    kind: z.enum(['http', 'rest']),
    domainName: z
      .string()
      .max(MAX_DOMAIN_NAME_LENGTH)
      .regex(DOMAIN_NAME_PATTERN, 'Enter a domain name such as api.example.com'),
    endpointType: z.enum(['REGIONAL', 'PRIVATE']),
    certificateArn,
    securityPolicy,
    policy: z
      .string()
      .max(MAX_POLICY_LENGTH)
      .refine(isJsonObject, 'Enter a JSON policy')
      .optional(),
    mutualTls: mutualTlsSchema.optional(),
    ownershipVerificationCertificateArn: certificateArn.optional(),
    tags: tagsSchema.shape.tags,
  })
  .refine((input) => input.kind === 'rest' || input.endpointType === 'REGIONAL', {
    message: 'HTTP and WebSocket APIs use regional domain names',
    path: ['endpointType'],
  })
  .refine((input) => input.kind === 'rest' || input.securityPolicy === 'TLS_1_2', {
    message: 'HTTP and WebSocket APIs need TLS 1.2',
    path: ['securityPolicy'],
  })
  .refine((input) => input.endpointType !== 'PRIVATE' || input.policy !== undefined, {
    message: 'A private domain name needs a resource policy',
    path: ['policy'],
  })
  .refine((input) => input.endpointType !== 'PRIVATE' || input.mutualTls === undefined, {
    message: 'Private domain names do not support mutual TLS',
    path: ['mutualTls'],
  })
  .refine(hasOwnershipCertificate, OWNERSHIP_CERTIFICATE_RULE);

/** Only the settings that change; API Gateway asks for a missing ownership certificate itself. */
export function updateDomainNameSchema(kind: DomainKind) {
  return z.object({
    certificateArn: certificateArn.optional(),
    securityPolicy: (kind === 'http' ? z.literal('TLS_1_2') : securityPolicy).optional(),
    mutualTls: mutualTlsSchema.nullable().optional(),
    ownershipVerificationCertificateArn: certificateArn.optional(),
    loaded: z
      .object({
        mutualTls: z
          .object({ truststoreUri: z.string(), truststoreVersion: z.string().nullable() })
          .nullable(),
      })
      .optional(),
  });
}

export const domainPolicySchema = z.object({
  policy: z.string().max(MAX_POLICY_LENGTH).refine(isJsonObject, 'Enter a JSON policy'),
  /** The policy that the page was opened with. */
  loaded: z.string().nullable().optional(),
});

export function apiMappingSchema(kind: DomainKind) {
  return z.object({
    apiId: z.string().min(1, 'Choose an API'),
    stage: z.string().min(1, 'Choose a stage').max(MAX_STAGE_NAME_LENGTH),
    path: z
      .string()
      .max(MAX_MAPPING_PATH_LENGTH)
      .refine((path) => path === '' || MAPPING_PATH_PATTERNS[kind].test(path), {
        message: MAPPING_PATH_MESSAGES[kind],
      }),
  });
}

/** Only what changes. A stage name says nothing without its API, so the two go together. */
export function updateApiMappingSchema(kind: DomainKind) {
  return (
    apiMappingSchema(kind)
      .partial()
      // A mapping that another tool made can have no stage
      .extend({ loaded: z.object({ apiId: z.string(), stage: z.string() }).optional() })
      .refine((input) => (input.apiId === undefined) === (input.stage === undefined), {
        message: 'Send the API and the stage together',
        path: ['stage'],
      })
  );
}

const domainParams = z.object({ domainKey: z.string().min(1) });
const mappingParams = domainParams.extend({ mappingId: z.string().min(1) });

/** The routes of one kind of domain name, mounted at /http or /rest. */
function createDomainKindRoutes(
  kind: DomainKind,
  service: DomainNamesService,
  mappings: ApiMappingsService,
) {
  const mappingSchema = apiMappingSchema(kind);
  return new Hono()
    .get('/:domainKey', validate('param', domainParams), async (context) => {
      const { domainKey } = context.req.valid('param');
      return context.json({ domainName: await service.getDomainName(kind, domainKey) });
    })
    .put(
      '/:domainKey',
      validate('param', domainParams),
      validate('json', updateDomainNameSchema(kind)),
      async (context) => {
        const { domainKey } = context.req.valid('param');
        const domainName = await service.updateDomainName(
          kind,
          domainKey,
          context.req.valid('json'),
        );
        return context.json({ domainName });
      },
    )
    .delete('/:domainKey', validate('param', domainParams), async (context) => {
      await service.deleteDomainName(kind, context.req.valid('param').domainKey);
      return context.body(null, 204);
    })
    .put(
      '/:domainKey/tags',
      validate('param', domainParams),
      validate('json', saveTagsSchema),
      async (context) => {
        const { domainKey } = context.req.valid('param');
        const { tags, loaded } = context.req.valid('json');
        await service.setTags(kind, domainKey, tags, loaded);
        return context.body(null, 204);
      },
    )
    .post(
      '/:domainKey/mappings',
      validate('param', domainParams),
      validate('json', mappingSchema),
      async (context) => {
        const { domainKey } = context.req.valid('param');
        await mappings.createMapping(kind, domainKey, context.req.valid('json'));
        return context.json({ mappings: await mappings.listMappings(kind, domainKey) }, 201);
      },
    )
    .put(
      '/:domainKey/mappings/:mappingId',
      validate('param', mappingParams),
      validate('json', updateApiMappingSchema(kind)),
      async (context) => {
        const { domainKey, mappingId } = context.req.valid('param');
        await mappings.updateMapping(kind, domainKey, mappingId, context.req.valid('json'));
        return context.json({ mappings: await mappings.listMappings(kind, domainKey) });
      },
    )
    .delete(
      '/:domainKey/mappings/:mappingId',
      validate('param', mappingParams),
      async (context) => {
        const { domainKey, mappingId } = context.req.valid('param');
        await mappings.deleteMapping(kind, domainKey, mappingId);
        return context.body(null, 204);
      },
    );
}

/** Custom domain names of HTTP and WebSocket APIs (/http) and of REST APIs (/rest). */
export function createDomainNameRoutes(service: DomainNamesService, mappings: ApiMappingsService) {
  return new Hono()
    .get('/', async (context) => context.json({ domainNames: await service.listDomainNames() }))
    .post('/', validate('json', createDomainNameSchema), async (context) => {
      const domainName = await service.createDomainName(context.req.valid('json'));
      return context.json({ domainName }, 201);
    })
    .get('/certificates', async (context) =>
      context.json({ certificates: await service.listCertificates() }),
    )
    .put(
      '/rest/:domainKey/policy',
      validate('param', domainParams),
      validate('json', domainPolicySchema),
      async (context) => {
        const { domainKey } = context.req.valid('param');
        const { policy, loaded } = context.req.valid('json');
        const domainName = await service.setPolicy(domainKey, policy, loaded);
        return context.json({ domainName });
      },
    )
    .route('/http', createDomainKindRoutes('http', service, mappings))
    .route('/rest', createDomainKindRoutes('rest', service, mappings));
}
