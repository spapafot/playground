import { Hono } from 'hono';
import { z } from 'zod';
import { validate } from '../../../validation.js';
import { changesSchema } from '../changes-schema.js';
import type { VpcContext } from '../vpc-context.js';
import { nameSchema, peeringConnectionIdSchema, tagsSchema, vpcIdSchema } from '../vpc-ids.js';
import {
  acceptPeeringConnection,
  createPeeringConnection,
  deletePeeringConnection,
  getPeeringConnection,
  listPeeringConnections,
  listPeeringRouteTables,
  rejectPeeringConnection,
  updatePeeringDnsSettings,
} from './peering-connections-service.js';

const HTTP_CREATED = 201;
const HTTP_NO_CONTENT = 204;

const connectionParam = z.object({ peeringConnectionId: peeringConnectionIdSchema });

const createSchema = z.object({
  name: nameSchema.optional(),
  requesterVpcId: vpcIdSchema,
  accepterVpcId: vpcIdSchema,
  tags: tagsSchema.default([]),
});

const dnsSettingsSchema = changesSchema({ requester: z.boolean(), accepter: z.boolean() });

const deleteQuery = z.object({ deleteRoutes: z.enum(['true', 'false']).default('false') });

/** /api/vpc/peering-connections: between two VPCs of the account in the Region. */
export function createPeeringConnectionsRoutes(context: VpcContext) {
  return new Hono()
    .get('/', async (request) =>
      request.json({ peeringConnections: await listPeeringConnections(context.ec2()) }),
    )
    .post('/', validate('json', createSchema), async (request) => {
      const peeringConnection = await createPeeringConnection(
        context.ec2(),
        request.req.valid('json'),
      );
      return request.json({ peeringConnection }, HTTP_CREATED);
    })
    .get('/:peeringConnectionId', validate('param', connectionParam), async (request) => {
      const { peeringConnectionId } = request.req.valid('param');
      return request.json({
        peeringConnection: await getPeeringConnection(context.ec2(), peeringConnectionId),
      });
    })
    .get(
      '/:peeringConnectionId/route-tables',
      validate('param', connectionParam),
      async (request) => {
        const { peeringConnectionId } = request.req.valid('param');
        return request.json({
          routeTables: await listPeeringRouteTables(context.ec2(), peeringConnectionId),
        });
      },
    )
    .post('/:peeringConnectionId/accept', validate('param', connectionParam), async (request) => {
      await acceptPeeringConnection(context.ec2(), request.req.valid('param').peeringConnectionId);
      return request.body(null, HTTP_NO_CONTENT);
    })
    .post('/:peeringConnectionId/reject', validate('param', connectionParam), async (request) => {
      await rejectPeeringConnection(context.ec2(), request.req.valid('param').peeringConnectionId);
      return request.body(null, HTTP_NO_CONTENT);
    })
    .patch(
      '/:peeringConnectionId/dns-settings',
      validate('param', connectionParam),
      validate('json', dnsSettingsSchema),
      async (request) => {
        await updatePeeringDnsSettings(
          context.ec2(),
          request.req.valid('param').peeringConnectionId,
          request.req.valid('json'),
        );
        return request.body(null, HTTP_NO_CONTENT);
      },
    )
    .delete(
      '/:peeringConnectionId',
      validate('param', connectionParam),
      validate('query', deleteQuery),
      async (request) => {
        await deletePeeringConnection(
          context.ec2(),
          request.req.valid('param').peeringConnectionId,
          { deletesRoutes: request.req.valid('query').deleteRoutes === 'true' },
        );
        return request.body(null, HTTP_NO_CONTENT);
      },
    );
}
