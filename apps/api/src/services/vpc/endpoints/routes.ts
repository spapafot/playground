import { Hono } from 'hono';
import { z } from 'zod';
import { validate } from '../../../validation.js';
import { listEditSchema } from '../list-edits.js';
import type { VpcContext } from '../vpc-context.js';
import {
  instanceConnectEndpointIdSchema,
  ipv4AddressSchema,
  nameSchema,
  routeTableIdSchema,
  securityGroupIdSchema,
  subnetIdSchema,
  tagsSchema,
  vpcEndpointIdSchema,
  vpcIdSchema,
} from '../vpc-ids.js';
import { listEndpointServices } from './endpoint-services-service.js';
import {
  createEndpoint,
  deleteEndpoint,
  getEndpoint,
  listEndpoints,
  updateEndpoint,
} from './endpoints-service.js';

const HTTP_CREATED = 201;
const HTTP_NO_CONTENT = 204;

const endpointParam = z.object({
  endpointId: z.union([vpcEndpointIdSchema, instanceConnectEndpointIdSchema]),
});

const serviceNameSchema = z.string().trim().min(1);

function isJsonObject(text: string): boolean {
  try {
    const value: unknown = JSON.parse(text);
    return typeof value === 'object' && value !== null && !Array.isArray(value);
  } catch {
    return false;
  }
}

const policySchema = z.string().refine(isJsonObject, 'Expected a policy as a JSON object');
const ipAddressTypeSchema = z.enum(['ipv4', 'ipv6', 'dualstack']).default('ipv4');
const securityGroupIdsSchema = z.array(securityGroupIdSchema);

const nameAndTags = { name: nameSchema.optional(), tags: tagsSchema.default([]) };
const serviceEndpoint = { ...nameAndTags, vpcId: vpcIdSchema, serviceName: serviceNameSchema };

const createSchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('Gateway'),
    ...serviceEndpoint,
    routeTableIds: z.array(routeTableIdSchema).default([]),
    policyDocument: policySchema.optional(),
  }),
  z.object({
    type: z.literal('Interface'),
    ...serviceEndpoint,
    subnets: z
      .array(z.object({ subnetId: subnetIdSchema, ipv4Address: ipv4AddressSchema.optional() }))
      .min(1),
    securityGroupIds: securityGroupIdsSchema.default([]),
    privateDnsEnabled: z.boolean().default(false),
    ipAddressType: ipAddressTypeSchema,
    policyDocument: policySchema.optional(),
  }),
  z.object({
    type: z.literal('GatewayLoadBalancer'),
    ...serviceEndpoint,
    subnetId: subnetIdSchema,
    ipAddressType: ipAddressTypeSchema,
  }),
  z.object({
    type: z.literal('InstanceConnect'),
    ...nameAndTags,
    subnetId: subnetIdSchema,
    securityGroupIds: securityGroupIdsSchema.default([]),
    preserveClientIp: z.boolean().default(false),
    ipAddressType: ipAddressTypeSchema,
  }),
]);

const updateSchema = z
  .strictObject({
    routeTableIds: listEditSchema(routeTableIdSchema).optional(),
    subnetIds: listEditSchema(subnetIdSchema).optional(),
    securityGroupIds: listEditSchema(securityGroupIdSchema).optional(),
    policy: z
      .object({ document: policySchema.nullable(), previous: z.string().nullable() })
      .optional(),
    privateDnsEnabled: z.boolean().optional(),
    preserveClientIp: z.boolean().optional(),
  })
  .refine((input) => Object.values(input).some((value) => value !== undefined), {
    message: 'Expected at least one setting to change',
  });

/** /api/vpc/endpoints: VPC and Instance Connect endpoints, and the services to connect to. */
export function createEndpointsRoutes(context: VpcContext) {
  return new Hono()
    .get('/', async (request) => request.json({ endpoints: await listEndpoints(context.ec2()) }))
    .post('/', validate('json', createSchema), async (request) => {
      const endpoint = await createEndpoint(context.ec2(), request.req.valid('json'));
      return request.json({ endpoint }, HTTP_CREATED);
    })
    .get(
      '/services',
      validate('query', z.object({ serviceName: serviceNameSchema.optional() })),
      async (request) =>
        request.json({
          services: await listEndpointServices(
            context.ec2(),
            request.req.valid('query').serviceName,
          ),
        }),
    )
    .get('/:endpointId', validate('param', endpointParam), async (request) =>
      request.json({
        endpoint: await getEndpoint(context.ec2(), request.req.valid('param').endpointId),
      }),
    )
    .patch(
      '/:endpointId',
      validate('param', endpointParam),
      validate('json', updateSchema),
      async (request) => {
        await updateEndpoint(
          context.ec2(),
          request.req.valid('param').endpointId,
          request.req.valid('json'),
        );
        return request.body(null, HTTP_NO_CONTENT);
      },
    )
    .delete('/:endpointId', validate('param', endpointParam), async (request) => {
      await deleteEndpoint(context.ec2(), request.req.valid('param').endpointId);
      return request.body(null, HTTP_NO_CONTENT);
    });
}
