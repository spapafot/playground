import { Hono } from 'hono';
import { z } from 'zod';
import { validate } from '../../../validation.js';
import type { VpcContext } from '../vpc-context.js';
import { dhcpOptionsIdSchema, ipv4AddressSchema, nameSchema, tagsSchema } from '../vpc-ids.js';
import {
  createDhcpOptionSet,
  deleteDhcpOptionSet,
  getDhcpOptionSet,
  listDhcpOptionSets,
  toDhcpConfigurations,
} from './dhcp-option-sets-service.js';

const HTTP_CREATED = 201;
const HTTP_NO_CONTENT = 204;
/** Each option takes up to four servers. */
const MAX_SERVERS = 4;
const MIN_LEASE_SECONDS = 140;
const MAX_LEASE_SECONDS = 2_147_483_647;
/** The name servers of the VPC itself. */
const AMAZON_PROVIDED_DNS = 'AmazonProvidedDNS';
// The emulator takes any text here
const DOMAIN_NAME_PATTERN =
  /^(?=.{1,253}$)[a-z\d]([a-z\d-]*[a-z\d])?(\.[a-z\d]([a-z\d-]*[a-z\d])?)*$/i;

const optionSetParam = z.object({ dhcpOptionsId: dhcpOptionsIdSchema });

const ipAddressSchema = z.union([z.ipv4(), z.ipv6()], { error: 'Expected an IP address' });
const nodeTypeSchema = z.union([z.literal(1), z.literal(2), z.literal(4), z.literal(8)]);

const createSchema = z
  .object({
    name: nameSchema.optional(),
    domainName: z.string().regex(DOMAIN_NAME_PATTERN, 'Expected a domain name').optional(),
    domainNameServers: z
      .array(z.union([z.literal(AMAZON_PROVIDED_DNS), ipAddressSchema]))
      .max(MAX_SERVERS)
      .default([]),
    ntpServers: z.array(ipAddressSchema).max(MAX_SERVERS).default([]),
    netbiosNameServers: z.array(ipv4AddressSchema).max(MAX_SERVERS).default([]),
    netbiosNodeType: nodeTypeSchema.optional(),
    ipv6PreferredLeaseTime: z.int().min(MIN_LEASE_SECONDS).max(MAX_LEASE_SECONDS).optional(),
    tags: tagsSchema.default([]),
  })
  .refine((input) => toDhcpConfigurations(input).length > 0, {
    message: 'Send at least one DHCP option',
  });

/** /api/vpc/dhcp-option-sets. Edit VPC settings puts a set on a VPC. */
export function createDhcpOptionSetsRoutes(context: VpcContext) {
  return new Hono()
    .get('/', async (request) =>
      request.json({ dhcpOptionSets: await listDhcpOptionSets(context.ec2()) }),
    )
    .post('/', validate('json', createSchema), async (request) => {
      const dhcpOptionSet = await createDhcpOptionSet(context.ec2(), request.req.valid('json'));
      return request.json({ dhcpOptionSet }, HTTP_CREATED);
    })
    .get('/:dhcpOptionsId', validate('param', optionSetParam), async (request) => {
      const { dhcpOptionsId } = request.req.valid('param');
      return request.json({ dhcpOptionSet: await getDhcpOptionSet(context.ec2(), dhcpOptionsId) });
    })
    .delete('/:dhcpOptionsId', validate('param', optionSetParam), async (request) => {
      await deleteDhcpOptionSet(context.ec2(), request.req.valid('param').dhcpOptionsId);
      return request.body(null, HTTP_NO_CONTENT);
    });
}
