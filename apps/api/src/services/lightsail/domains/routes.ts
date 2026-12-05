import { Hono } from 'hono';
import { z } from 'zod';
import { validate } from '../../../validation.js';
import type { LightsailContext } from '../lightsail-context.js';
import { resourceNameSchema, tagsInputSchema } from '../lightsail-schemas.js';
import { createCertificate, deleteCertificate, listCertificates } from './certificates-service.js';
import {
  domainEntryTargetIssue,
  isDomainEntryName,
  isZoneName,
} from './domain-entry-validation.js';
import {
  createDomain,
  createDomainEntry,
  deleteDomain,
  deleteDomainEntry,
  DOMAIN_ENTRY_TYPES,
  getDomain,
  listAliasTargets,
  listDomains,
  updateDomainEntry,
} from './domains-service.js';

// A certificate covers its primary domain and at most 9 more
export const MAX_SUBJECT_ALTERNATIVE_NAMES = 9;
const MAX_ENTRY_TARGET_LENGTH = 4000;
const ZONE_NAME_MESSAGE = 'Enter a domain name such as example.com';

const zoneNameSchema = z
  .string()
  .trim()
  .toLowerCase()
  .refine(isZoneName, { message: ZONE_NAME_MESSAGE });

const createDomainSchema = z.object({
  domainName: zoneNameSchema,
  tags: tagsInputSchema.default([]),
});

const domainEntrySchema = z
  .object({
    /** The full name: the zone itself (example.com) or a name under it (www.example.com). */
    name: z
      .string()
      .trim()
      .refine(isDomainEntryName, { message: 'Enter a domain name such as www.example.com' }),
    type: z.enum(DOMAIN_ENTRY_TYPES),
    target: z.string().trim().min(1).max(MAX_ENTRY_TARGET_LENGTH),
    isAlias: z.boolean().default(false),
  })
  .superRefine((entry, context) => {
    const issue = domainEntryTargetIssue(entry.type, entry.target, entry.isAlias);
    if (issue) context.addIssue({ code: 'custom', path: ['target'], message: issue });
  });

const createCertificateSchema = z
  .object({
    certificateName: resourceNameSchema,
    domainName: zoneNameSchema,
    subjectAlternativeNames: z.array(zoneNameSchema).max(MAX_SUBJECT_ALTERNATIVE_NAMES).default([]),
    tags: tagsInputSchema.default([]),
  })
  .refine(
    (input) =>
      new Set([input.domainName, ...input.subjectAlternativeNames]).size ===
      input.subjectAlternativeNames.length + 1,
    {
      path: ['subjectAlternativeNames'],
      message: 'Each domain can be listed once',
    },
  );

/**
 * DNS zones and SSL/TLS certificates. GET /certificates is shared: distributions pick from it.
 * Static segments (alias-targets) come before :name.
 */
export function createDomainsRoutes(context: LightsailContext): Hono {
  const routes = new Hono();

  routes.get('/certificates', async (c) =>
    c.json({ certificates: await listCertificates(context) }),
  );

  routes.post('/certificates', validate('json', createCertificateSchema), async (c) => {
    const certificate = await createCertificate(context, c.req.valid('json'));
    return c.json({ certificate }, 201);
  });

  routes.delete('/certificates/:name', async (c) => {
    await deleteCertificate(context, c.req.param('name'));
    return c.body(null, 204);
  });

  routes.get('/domains', async (c) => c.json({ domains: await listDomains(context) }));

  routes.post('/domains', validate('json', createDomainSchema), async (c) => {
    const { domainName, tags } = c.req.valid('json');
    const domain = await createDomain(context, domainName, tags);
    return c.json({ domain }, 201);
  });

  routes.get('/domains/alias-targets', async (c) =>
    c.json({ aliasTargets: await listAliasTargets(context) }),
  );

  routes.get('/domains/:name', async (c) =>
    c.json({ domain: await getDomain(context, c.req.param('name')) }),
  );

  routes.delete('/domains/:name', async (c) => {
    await deleteDomain(context, c.req.param('name'));
    return c.body(null, 204);
  });

  routes.post('/domains/:name/entries', validate('json', domainEntrySchema), async (c) => {
    const entry = await createDomainEntry(context, c.req.param('name'), c.req.valid('json'));
    return c.json({ entry }, 201);
  });

  routes.put('/domains/:name/entries/:id', validate('json', domainEntrySchema), async (c) => {
    await updateDomainEntry(context, c.req.param('name'), c.req.param('id'), c.req.valid('json'));
    return c.body(null, 204);
  });

  routes.delete('/domains/:name/entries/:id', async (c) => {
    await deleteDomainEntry(context, c.req.param('name'), c.req.param('id'));
    return c.body(null, 204);
  });

  return routes;
}
