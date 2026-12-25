import { isIPv4, isIPv6 } from 'node:net';
import { CacheConfigType } from '@aws-sdk/client-amplify';
import { Hono } from 'hono';
import { z } from 'zod';
import { validate } from '../../../validation.js';
import { editBody } from '../../shared/edit-body.js';
import type { AmplifyAreaRoutes } from '../amplify-context.js';
import { getAccessControl, updateAccessControl } from './access-control-service.js';
import {
  createDomain,
  deleteDomain,
  getDomain,
  listDomains,
  updateDomain,
} from './domains-service.js';
import { applyFirewall, getFirewall, listWebAcls, removeFirewall } from './firewall-service.js';
import {
  CUSTOM_RULE_STATUSES,
  getCustomHeaders,
  updateCacheConfig,
  updateCustomHeaders,
  updateCustomRules,
} from './hosting-service.js';
import { getNotifications, updateNotifications } from './notifications-service.js';
import {
  appParamsSchema,
  branchNameSchema,
  domainNameSchema,
  domainParamsSchema,
} from './route-params.js';

// AWS's limits where it has them: 50 branches and sub-domains per app, 25,000 characters of
// custom headers, 2048 characters per rule field, 10,000 addresses per IP set
const MAX_BRANCHES = 50;
const MAX_CREDENTIAL_LENGTH = 255;
const MAX_NOTIFICATIONS = 100;
const MAX_EMAIL_LENGTH = 254;
const MAX_SUB_DOMAINS = 50;
const MAX_PREFIX_LENGTH = 255;
const MAX_CUSTOM_HEADERS_LENGTH = 25_000;
const MAX_CUSTOM_RULES = 500;
const MAX_RULE_FIELD_LENGTH = 2048;
const MAX_IP_ADDRESSES = 10_000;
const MAX_COUNTRY_CODES = 250;
const MAX_IPV4_PREFIX = 32;
const MAX_IPV6_PREFIX = 128;

const USERNAME_PATTERN = /^[^:]*$/;
const SUB_DOMAIN_PREFIX_PATTERN =
  /^$|^(?!-)[A-Za-z0-9-]{0,62}[A-Za-z0-9](\.(?!-)[A-Za-z0-9-]{0,62}[A-Za-z0-9])*$/;
const COUNTRY_CODE_PATTERN = /^[A-Z]{2}$/;
const PREFIX_LENGTH_PATTERN = /^\d{1,3}$/;
// Amplify takes only global (CloudFront scope) web ACLs
const GLOBAL_WEB_ACL_ARN_PATTERN =
  /^arn:aws:wafv2:[a-z0-9-]+:\d{12}:global\/webacl\/[\w-]+\/[\w-]+$/;

const CREDENTIALS_MESSAGE =
  'Enter both a username and a password, or leave both empty to keep the saved ones';

const credentialFields = {
  restricted: z.boolean(),
  username: z
    .string()
    .trim()
    .max(MAX_CREDENTIAL_LENGTH)
    .regex(USERNAME_PATTERN, 'A username cannot contain ":"')
    .optional(),
  password: z.string().max(MAX_CREDENTIAL_LENGTH).optional(),
};

function hasBothOrNeither(setting: { username?: string; password?: string }): boolean {
  return Boolean(setting.username) === Boolean(setting.password);
}

function isUnique(values: string[]): boolean {
  return new Set(values).size === values.length;
}

const accessSettingSchema = z
  .object(credentialFields)
  .refine(hasBothOrNeither, { message: CREDENTIALS_MESSAGE, path: ['password'] });

const branchAccessSchema = z
  .object({ branchName: branchNameSchema, ...credentialFields })
  .refine(hasBothOrNeither, { message: CREDENTIALS_MESSAGE, path: ['password'] });

const loadedAccessSchema = z
  .object({
    allBranches: z.boolean(),
    appHasCredentials: z.boolean(),
    branches: z.array(
      z.object({ branchName: z.string(), restricted: z.boolean(), hasCredentials: z.boolean() }),
    ),
  })
  .optional();

export const accessControlSchema = z.discriminatedUnion('allBranches', [
  z.object({
    allBranches: z.literal(true),
    setting: accessSettingSchema,
    loaded: loadedAccessSchema,
  }),
  z.object({
    allBranches: z.literal(false),
    loaded: loadedAccessSchema,
    branches: z
      .array(branchAccessSchema)
      .max(MAX_BRANCHES)
      .refine((rows) => isUnique(rows.map((row) => row.branchName)), 'Each branch can appear once'),
  }),
]);

/** Null for "All branches". */
const notificationScope = branchNameSchema.nullable();

export const notificationsSchema = editBody(
  {
    notifications: z
      .array(
        z.object({
          branch: notificationScope,
          email: z.email('Enter a valid email address.').max(MAX_EMAIL_LENGTH),
        }),
      )
      .max(MAX_NOTIFICATIONS),
  },
  z.object({
    notifications: z.array(z.object({ branch: notificationScope, email: z.string() })),
  }),
);

const subDomainsSchema = z
  .array(
    z.object({
      prefix: z
        .string()
        .trim()
        .max(MAX_PREFIX_LENGTH)
        .regex(SUB_DOMAIN_PREFIX_PATTERN, 'Enter a subdomain such as www, or leave it empty'),
      branchName: branchNameSchema,
    }),
  )
  .min(1)
  .max(MAX_SUB_DOMAINS)
  .refine(
    (subDomains) => isUnique(subDomains.map((subDomain) => subDomain.prefix.toLowerCase())),
    'Each subdomain can appear once',
  );

export const createDomainSchema = z.object({
  domainName: domainNameSchema,
  subDomains: subDomainsSchema,
  redirectRootToWww: z.boolean().optional(),
});

export const updateDomainSchema = editBody(
  { subDomains: subDomainsSchema },
  z.object({
    subDomains: z.array(z.object({ prefix: z.string(), branchName: z.string() })),
  }),
);

export const customHeadersSchema = z.object({
  customHeaders: z.string().max(MAX_CUSTOM_HEADERS_LENGTH),
  loaded: z.object({ customHeaders: z.string() }).optional(),
});

export const cacheSchema = z.object({ cacheConfigType: z.enum(CacheConfigType) });

const ruleField = z.string().trim().min(1).max(MAX_RULE_FIELD_LENGTH);

export const customRulesSchema = editBody(
  {
    customRules: z
      .array(
        z.object({
          source: ruleField,
          target: ruleField,
          status: z.enum(CUSTOM_RULE_STATUSES),
          condition: z.string().trim().max(MAX_RULE_FIELD_LENGTH).nullish(),
        }),
      )
      .max(MAX_CUSTOM_RULES),
  },
  z.object({
    customRules: z.array(
      z.object({
        source: z.string(),
        target: z.string(),
        status: z.string().nullable(),
        condition: z.string().nullable(),
      }),
    ),
  }),
);

function isCidr(text: string): boolean {
  const [address = '', prefixLength = '', ...rest] = text.split('/');
  if (rest.length > 0 || !PREFIX_LENGTH_PATTERN.test(prefixLength)) return false;
  const bits = Number(prefixLength);
  // AWS WAF takes every range but /0
  if (isIPv4(address)) return bits >= 1 && bits <= MAX_IPV4_PREFIX;
  return isIPv6(address) && bits >= 1 && bits <= MAX_IPV6_PREFIX;
}

const listActionSchema = z.enum(['ALLOW', 'BLOCK']);

function unique(values: string[]): string[] {
  return [...new Set(values)];
}

const loadedFirewallSchema = z
  .object({
    webAclArn: z.string().nullable(),
    settings: z.object({
      amplifyRecommended: z.boolean(),
      restrictDefaultDomain: z.boolean(),
      ipProtection: z
        .object({ action: listActionSchema, addresses: z.array(z.string()) })
        .nullable(),
      countryProtection: z
        .object({ action: listActionSchema, countryCodes: z.array(z.string()) })
        .nullable(),
    }),
  })
  .optional();

/** A switch that is left out keeps its rules. */
export const firewallSchema = z.discriminatedUnion('source', [
  z.object({
    source: z.literal('NEW'),
    loaded: loadedFirewallSchema,
    amplifyRecommended: z.boolean().optional(),
    restrictDefaultDomain: z.boolean().optional(),
    ipProtection: z
      .object({
        action: listActionSchema,
        addresses: z
          .array(
            z.string().trim().refine(isCidr, 'Enter an IPv4 or IPv6 CIDR, such as 192.0.2.0/24'),
          )
          .min(1)
          .max(MAX_IP_ADDRESSES)
          .transform(unique),
      })
      .nullable()
      .optional(),
    countryProtection: z
      .object({
        action: listActionSchema,
        countryCodes: z
          .array(z.string().regex(COUNTRY_CODE_PATTERN, 'Enter a two-letter country code'))
          .min(1)
          .max(MAX_COUNTRY_CODES)
          .transform(unique),
      })
      .nullable()
      .optional(),
  }),
  z.object({
    source: z.literal('EXISTING'),
    loaded: loadedFirewallSchema,
    webAclArn: z.string().regex(GLOBAL_WEB_ACL_ARN_PATTERN, 'Choose a global (CloudFront) web ACL'),
  }),
]);

/**
 * Hosting: Access control, Build notifications, Custom domains, Custom headers and cache,
 * Firewall, and Rewrites and redirects.
 */
export const createHostingRoutes: AmplifyAreaRoutes = (context) =>
  new Hono()
    .get('/apps/:appId/access', validate('param', appParamsSchema), async (c) =>
      c.json({ accessControl: await getAccessControl(context, c.req.valid('param').appId) }),
    )
    .put(
      '/apps/:appId/access',
      validate('param', appParamsSchema),
      validate('json', accessControlSchema),
      async (c) =>
        c.json({
          accessControl: await updateAccessControl(
            context,
            c.req.valid('param').appId,
            c.req.valid('json'),
          ),
        }),
    )
    .get('/apps/:appId/notifications', validate('param', appParamsSchema), async (c) =>
      c.json({ notifications: await getNotifications(context, c.req.valid('param').appId) }),
    )
    .put(
      '/apps/:appId/notifications',
      validate('param', appParamsSchema),
      validate('json', notificationsSchema),
      async (c) =>
        c.json({
          notifications: await updateNotifications(
            context,
            c.req.valid('param').appId,
            c.req.valid('json'),
          ),
        }),
    )
    .get('/apps/:appId/domains', validate('param', appParamsSchema), async (c) =>
      c.json({ domains: await listDomains(context, c.req.valid('param').appId) }),
    )
    .post(
      '/apps/:appId/domains',
      validate('param', appParamsSchema),
      validate('json', createDomainSchema),
      async (c) =>
        c.json(
          { domain: await createDomain(context, c.req.valid('param').appId, c.req.valid('json')) },
          201,
        ),
    )
    .get('/apps/:appId/domains/:domainName', validate('param', domainParamsSchema), async (c) => {
      const { appId, domainName } = c.req.valid('param');
      return c.json({ domain: await getDomain(context, appId, domainName) });
    })
    .put(
      '/apps/:appId/domains/:domainName',
      validate('param', domainParamsSchema),
      validate('json', updateDomainSchema),
      async (c) => {
        const { appId, domainName } = c.req.valid('param');
        const domain = await updateDomain(context, appId, domainName, c.req.valid('json'));
        return c.json({ domain });
      },
    )
    .delete(
      '/apps/:appId/domains/:domainName',
      validate('param', domainParamsSchema),
      async (c) => {
        const { appId, domainName } = c.req.valid('param');
        await deleteDomain(context, appId, domainName);
        return c.body(null, 204);
      },
    )
    .get('/apps/:appId/custom-headers', validate('param', appParamsSchema), async (c) =>
      c.json({ customHeaders: await getCustomHeaders(context, c.req.valid('param').appId) }),
    )
    .put(
      '/apps/:appId/custom-headers',
      validate('param', appParamsSchema),
      validate('json', customHeadersSchema),
      async (c) =>
        c.json({
          customHeaders: await updateCustomHeaders(
            context,
            c.req.valid('param').appId,
            c.req.valid('json'),
          ),
        }),
    )
    .put(
      '/apps/:appId/cache',
      validate('param', appParamsSchema),
      validate('json', cacheSchema),
      async (c) =>
        c.json({
          app: await updateCacheConfig(
            context,
            c.req.valid('param').appId,
            c.req.valid('json').cacheConfigType,
          ),
        }),
    )
    .put(
      '/apps/:appId/custom-rules',
      validate('param', appParamsSchema),
      validate('json', customRulesSchema),
      async (c) =>
        c.json({
          app: await updateCustomRules(context, c.req.valid('param').appId, c.req.valid('json')),
        }),
    )
    .get('/apps/:appId/firewall', validate('param', appParamsSchema), async (c) =>
      c.json({ firewall: await getFirewall(context, c.req.valid('param').appId) }),
    )
    .post(
      '/apps/:appId/firewall',
      validate('param', appParamsSchema),
      validate('json', firewallSchema),
      async (c) =>
        c.json(
          {
            firewall: await applyFirewall(context, c.req.valid('param').appId, c.req.valid('json')),
          },
          201,
        ),
    )
    .put(
      '/apps/:appId/firewall',
      validate('param', appParamsSchema),
      validate('json', firewallSchema),
      async (c) =>
        c.json({
          firewall: await applyFirewall(context, c.req.valid('param').appId, c.req.valid('json')),
        }),
    )
    .delete('/apps/:appId/firewall', validate('param', appParamsSchema), async (c) => {
      await removeFirewall(context, c.req.valid('param').appId);
      return c.body(null, 204);
    })
    .get('/apps/:appId/web-acls', validate('param', appParamsSchema), async (c) =>
      c.json({ webAcls: await listWebAcls(context) }),
    );
