import { isIPv4, isIPv6 } from 'node:net';
import { z } from 'zod';
import { descriptionSchema, nameSchema, scopeSchema } from '../waf-common.js';

/** The number of addresses that AWS takes in one set. */
const MAX_ADDRESSES = 10_000;
const MAX_PATTERN_LENGTH = 512;

export const addressVersionSchema = z.enum(['IPV4', 'IPV6']);

/** Tells an address with its prefix length, and not whether the version fits. */
const cidrSchema = z.string().refine((text) => {
  const [address = '', prefix = '', ...rest] = text.split('/');
  if (rest.length > 0 || !/^\d{1,3}$/.test(prefix)) return false;
  return (isIPv4(address) && Number(prefix) <= 32) || (isIPv6(address) && Number(prefix) <= 128);
}, 'Use CIDR notation, for example 192.0.2.44/32 or 2001:db8::/32');

export const addressesSchema = z.array(cidrSchema).max(MAX_ADDRESSES);

const patternsSchema = z.array(z.string().min(1).max(MAX_PATTERN_LENGTH));

const newSet = { name: nameSchema, scope: scopeSchema, description: descriptionSchema };

export const createIpSetSchema = z.object({
  ...newSet,
  addressVersion: addressVersionSchema,
  addresses: addressesSchema,
});

const ipSetContent = z.object({ description: descriptionSchema, addresses: addressesSchema });
export const updateIpSetSchema = ipSetContent.extend({
  // What WAF stores, which is not for this schema to judge
  loaded: z.object({ description: z.string().nullable(), addresses: z.array(z.string()) }),
});

export const createRegexPatternSetSchema = z.object({ ...newSet, patterns: patternsSchema });

const patternSetContent = z.object({ description: descriptionSchema, patterns: patternsSchema });
export const updateRegexPatternSetSchema = patternSetContent.extend({
  loaded: z.object({ description: z.string().nullable(), patterns: z.array(z.string()) }),
});
