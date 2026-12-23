import { Hono } from 'hono';
import { z } from 'zod';
import { validate } from '../../../validation.js';
import { listEditSchema } from '../list-edits.js';
import type { VpcContext } from '../vpc-context.js';
import {
  endpointServiceIdSchema,
  nameSchema,
  tagsSchema,
  vpcEndpointIdSchema,
} from '../vpc-ids.js';
import {
  answerEndpointConnection,
  listEndpointConnections,
} from './endpoint-connections-service.js';
import {
  createEndpointService,
  deleteEndpointService,
  getEndpointService,
  listEndpointServices,
  listLoadBalancers,
  updateEndpointService,
  verifyPrivateDnsName,
} from './endpoint-services-service.js';

const HTTP_CREATED = 201;
const HTTP_NO_CONTENT = 204;

const serviceParam = z.object({ serviceId: endpointServiceIdSchema });
const connectionParam = serviceParam.extend({ endpointId: vpcEndpointIdSchema });

const loadBalancerArnSchema = z.string().trim().min(1);
const loadBalancerArnsSchema = z.array(loadBalancerArnSchema).min(1);
const addressTypeSchema = z.enum(['ipv4', 'ipv6']);
const addressTypesSchema = z.array(addressTypeSchema).min(1);
const privateDnsNameSchema = z.string().trim().min(1);

const createSchema = z.object({
  name: nameSchema.optional(),
  loadBalancerArns: loadBalancerArnsSchema,
  acceptanceRequired: z.boolean().default(true),
  privateDnsName: privateDnsNameSchema.optional(),
  supportedIpAddressTypes: addressTypesSchema.default(['ipv4']),
  tags: tagsSchema.default([]),
});

const updateSchema = z
  .strictObject({
    loadBalancerArns: listEditSchema(loadBalancerArnSchema).optional(),
    acceptanceRequired: z.boolean().optional(),
    privateDnsName: privateDnsNameSchema.nullable().optional(),
    supportedIpAddressTypes: listEditSchema(addressTypeSchema).optional(),
  })
  .refine((input) => Object.values(input).some((value) => value !== undefined), {
    message: 'Expected at least one setting to change',
  });

const answerSchema = z.object({ answer: z.enum(['accept', 'reject']) });

/** /api/vpc/endpoint-services: the services of this account and the connections to them. */
export function createEndpointServicesRoutes(context: VpcContext) {
  const clients = () => ({ ec2: context.ec2(), elbv2: context.elbv2() });
  return new Hono()
    .get('/', async (request) =>
      request.json({ endpointServices: await listEndpointServices(context.ec2()) }),
    )
    .post('/', validate('json', createSchema), async (request) => {
      const endpointService = await createEndpointService(clients(), request.req.valid('json'));
      return request.json({ endpointService }, HTTP_CREATED);
    })
    .get('/load-balancers', async (request) =>
      request.json({ loadBalancers: await listLoadBalancers(clients()) }),
    )
    .get('/:serviceId', validate('param', serviceParam), async (request) =>
      request.json({
        endpointService: await getEndpointService(
          context.ec2(),
          request.req.valid('param').serviceId,
        ),
      }),
    )
    .patch(
      '/:serviceId',
      validate('param', serviceParam),
      validate('json', updateSchema),
      async (request) => {
        await updateEndpointService(
          clients(),
          request.req.valid('param').serviceId,
          request.req.valid('json'),
        );
        return request.body(null, HTTP_NO_CONTENT);
      },
    )
    .post(
      '/:serviceId/private-dns-verification',
      validate('param', serviceParam),
      async (request) => {
        await verifyPrivateDnsName(context.ec2(), request.req.valid('param').serviceId);
        return request.body(null, HTTP_NO_CONTENT);
      },
    )
    .get('/:serviceId/connections', validate('param', serviceParam), async (request) =>
      request.json({
        endpointConnections: await listEndpointConnections(
          context.ec2(),
          request.req.valid('param').serviceId,
        ),
      }),
    )
    .put(
      '/:serviceId/connections/:endpointId',
      validate('param', connectionParam),
      validate('json', answerSchema),
      async (request) => {
        const { serviceId, endpointId } = request.req.valid('param');
        await answerEndpointConnection(
          context.ec2(),
          serviceId,
          endpointId,
          request.req.valid('json').answer,
        );
        return request.body(null, HTTP_NO_CONTENT);
      },
    )
    .delete('/:serviceId', validate('param', serviceParam), async (request) => {
      await deleteEndpointService(context.ec2(), request.req.valid('param').serviceId);
      return request.body(null, HTTP_NO_CONTENT);
    });
}
