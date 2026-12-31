import { Hono } from 'hono';
import { z } from 'zod';
import { validate } from '../../validation.js';
import {
  isKeyOfCertificate,
  PEM_MESSAGES,
  reencodedPemField,
  toCertificateChainPem,
  toCertificatePem,
  toPrivateKeyPem,
} from '../shared/pem.js';
import { isReservedTagKey, RESERVED_TAG_PREFIX } from '../shared/tags.js';
import type { AcmService } from './acm-service.js';
import type { DnsRecordsService } from './dns-records-service.js';

// The limits of RequestCertificate and ImportCertificate
const MAX_COMMON_NAME_LENGTH = 64;
const MAX_DOMAIN_NAME_LENGTH = 253;
const MAX_DOMAIN_NAMES = 100;
const MAX_CERTIFICATE_LENGTH = 32_768;
const MAX_PRIVATE_KEY_LENGTH = 5120;
const MAX_CERTIFICATE_CHAIN_LENGTH = 2_097_152;
const MAX_TAGS = 50;
const MAX_TAG_KEY_LENGTH = 128;
const MAX_TAG_VALUE_LENGTH = 256;

/** ACM's own rule: at least two labels, and "*" only as the whole first one. */
const DOMAIN_NAME_PATTERN =
  /^(\*\.)?(((?!-)[A-Za-z0-9-]{0,62}[A-Za-z0-9])\.)+((?!-)[A-Za-z0-9-]{1,62}[A-Za-z0-9])$/;

/** The shared message speaks of a file, and this key is typed in. */
const TYPED_PRIVATE_KEY_MESSAGE =
  'Enter one unencrypted PEM private key, from -----BEGIN PRIVATE KEY----- to -----END PRIVATE KEY-----.';

const tagsSchema = z
  .record(
    z
      .string()
      .min(1)
      .max(MAX_TAG_KEY_LENGTH)
      .refine((key) => !isReservedTagKey(key), {
        message: `Tag keys can't start with "${RESERVED_TAG_PREFIX}"`,
      }),
    z.string().max(MAX_TAG_VALUE_LENGTH),
  )
  .refine((tags) => Object.keys(tags).length <= MAX_TAGS, {
    message: `A certificate has at most ${MAX_TAGS} tags`,
  });

const requestSchema = z.object({
  domainNames: z
    .array(
      z
        .string()
        .max(MAX_DOMAIN_NAME_LENGTH)
        .regex(DOMAIN_NAME_PATTERN, 'Expected a domain name such as www.example.com'),
    )
    .min(1, 'Give at least one domain name')
    .max(MAX_DOMAIN_NAMES, `A certificate has at most ${MAX_DOMAIN_NAMES} domain names`)
    .refine(([commonName]) => (commonName ?? '').length <= MAX_COMMON_NAME_LENGTH, {
      message: `The first domain name can have up to ${MAX_COMMON_NAME_LENGTH} characters`,
    }),
  keyAlgorithm: z.enum(['RSA_2048', 'EC_prime256v1', 'EC_secp384r1']),
  allowsExport: z.boolean(),
  tags: tagsSchema.optional(),
});

/** Every PEM is parsed and re-encoded: a broken one would stop the emulator, see shared/pem.ts. */
const certificateMaterialShape = {
  certificateBody: reencodedPemField(
    toCertificatePem,
    PEM_MESSAGES.certificate,
    MAX_CERTIFICATE_LENGTH,
  ),
  privateKey: reencodedPemField(toPrivateKeyPem, TYPED_PRIVATE_KEY_MESSAGE, MAX_PRIVATE_KEY_LENGTH),
  certificateChain: reencodedPemField(
    toCertificateChainPem,
    PEM_MESSAGES.certificateChain,
    MAX_CERTIFICATE_CHAIN_LENGTH,
  ).optional(),
};

const KEY_MISMATCH = {
  message: 'The private key does not belong to the certificate.',
  path: ['privateKey'],
};

const reimportSchema = z
  .object(certificateMaterialShape)
  .refine((input) => isKeyOfCertificate(input.privateKey, input.certificateBody), KEY_MISMATCH);

const importSchema = z
  .object({ ...certificateMaterialShape, tags: tagsSchema.optional() })
  .refine((input) => isKeyOfCertificate(input.privateKey, input.certificateBody), KEY_MISMATCH);

const setTagsSchema = z.object({
  tags: tagsSchema,
  loaded: z.record(z.string(), z.string()).optional(),
});

const createRecordsSchema = z.object({
  domainNames: z
    .array(z.string().max(MAX_DOMAIN_NAME_LENGTH))
    .min(1, 'Choose at least one domain')
    .max(MAX_DOMAIN_NAMES),
});

export function createAcmRoutes(service: AcmService, dnsRecords: DnsRecordsService) {
  return new Hono()
    .get('/certificates', async (context) =>
      context.json({ certificates: await service.listCertificates() }),
    )
    .post('/certificates', validate('json', requestSchema), async (context) =>
      context.json(
        { certificate: await service.requestCertificate(context.req.valid('json')) },
        201,
      ),
    )
    .post('/certificates/import', validate('json', importSchema), async (context) =>
      context.json(
        { certificate: await service.importCertificate(context.req.valid('json')) },
        201,
      ),
    )
    .get('/certificates/:certificateId', async (context) =>
      context.json({
        certificate: await service.getCertificate(context.req.param('certificateId')),
      }),
    )
    .put(
      '/certificates/:certificateId/import',
      validate('json', reimportSchema),
      async (context) => {
        await service.reimportCertificate(
          context.req.param('certificateId'),
          context.req.valid('json'),
        );
        return context.body(null, 204);
      },
    )
    .put('/certificates/:certificateId/tags', validate('json', setTagsSchema), async (context) => {
      await service.setTags(context.req.param('certificateId'), context.req.valid('json'));
      return context.body(null, 204);
    })
    .get('/certificates/:certificateId/domains', async (context) =>
      context.json({ domains: await dnsRecords.listDomains(context.req.param('certificateId')) }),
    )
    .post(
      '/certificates/:certificateId/dns-records',
      validate('json', createRecordsSchema),
      async (context) => {
        const hostedZones = await dnsRecords.createRecords(
          context.req.param('certificateId'),
          context.req.valid('json').domainNames,
        );
        return context.json({ hostedZones }, 201);
      },
    )
    .delete('/certificates/:certificateId', async (context) => {
      await service.deleteCertificate(context.req.param('certificateId'));
      return context.body(null, 204);
    });
}
