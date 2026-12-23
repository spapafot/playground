import { RouteServerPeerLivenessMode } from '@aws-sdk/client-ec2';
import { type Context, Hono } from 'hono';
import { z } from 'zod';
import { validate } from '../../../validation.js';
import type { VpcContext } from '../vpc-context.js';
import {
  ipv4AddressSchema,
  nameSchema,
  routeServerEndpointIdSchema,
  routeServerIdSchema,
  routeServerPeerIdSchema,
  routeTableIdSchema,
  subnetIdSchema,
  tagsSchema,
  vpcIdSchema,
} from '../vpc-ids.js';
import {
  createRouteServerEndpoint,
  deleteRouteServerEndpoint,
  listRouteServerEndpoints,
} from './route-server-endpoints-service.js';
import {
  createRouteServerPeer,
  deleteRouteServerPeer,
  listRouteServerPeers,
} from './route-server-peers-service.js';
import {
  disableRouteServerPropagation,
  enableRouteServerPropagation,
  listRouteServerPropagations,
} from './route-server-propagations-service.js';
import {
  associateRouteServer,
  createRouteServer,
  deleteRouteServer,
  disassociateRouteServer,
  getRouteServer,
  listRouteServers,
  requireAssociatedVpc,
  updatePersistRoutes,
} from './route-servers-service.js';

const HTTP_CREATED = 201;
const HTTP_NO_CONTENT = 204;
const MAX_ASN = 4_294_967_295;
const MAX_PERSIST_ROUTES_MINUTES = 5;

const routeServerParam = z.object({ routeServerId: routeServerIdSchema });
const endpointParam = routeServerParam.extend({ endpointId: routeServerEndpointIdSchema });
const peerParam = routeServerParam.extend({ peerId: routeServerPeerIdSchema });
const propagationParam = routeServerParam.extend({ routeTableId: routeTableIdSchema });

const asnSchema = z.number().int().min(1).max(MAX_ASN);
/** Minutes, or null to keep no routes. */
const persistRoutesDurationSchema = z
  .number()
  .int()
  .min(1)
  .max(MAX_PERSIST_ROUTES_MINUTES)
  .nullable();

const createSchema = z.object({
  name: nameSchema.optional(),
  amazonSideAsn: asnSchema,
  persistRoutesDuration: persistRoutesDurationSchema.default(null),
  tags: tagsSchema.default([]),
});
const updateSchema = z.object({ persistRoutesDuration: persistRoutesDurationSchema });
const associationSchema = z.object({ vpcId: vpcIdSchema });
const createEndpointSchema = z.object({
  name: nameSchema.optional(),
  subnetId: subnetIdSchema,
  tags: tagsSchema.default([]),
});
const createPeerSchema = z.object({
  name: nameSchema.optional(),
  endpointId: routeServerEndpointIdSchema,
  peerAddress: ipv4AddressSchema,
  peerAsn: asnSchema,
  livenessDetection: z
    .enum(RouteServerPeerLivenessMode)
    .default(RouteServerPeerLivenessMode.BGP_KEEPALIVE),
  tags: tagsSchema.default([]),
});

function noContent(request: Context) {
  return request.body(null, HTTP_NO_CONTENT);
}

/** /api/vpc/route-servers: the route servers, and what the tabs of one show. */
export function createRouteServersRoutes(context: VpcContext) {
  return new Hono()
    .get('/', async (request) =>
      request.json({ routeServers: await listRouteServers(context.ec2()) }),
    )
    .post('/', validate('json', createSchema), async (request) => {
      const routeServer = await createRouteServer(context.ec2(), request.req.valid('json'));
      return request.json({ routeServer }, HTTP_CREATED);
    })
    .get('/:routeServerId', validate('param', routeServerParam), async (request) =>
      request.json({
        routeServer: await getRouteServer(context.ec2(), request.req.valid('param').routeServerId),
      }),
    )
    .patch(
      '/:routeServerId',
      validate('param', routeServerParam),
      validate('json', updateSchema),
      async (request) => {
        await updatePersistRoutes(
          context.ec2(),
          request.req.valid('param').routeServerId,
          request.req.valid('json').persistRoutesDuration,
        );
        return noContent(request);
      },
    )
    .delete('/:routeServerId', validate('param', routeServerParam), async (request) => {
      await deleteRouteServer(context.ec2(), request.req.valid('param').routeServerId);
      return noContent(request);
    })
    .put(
      '/:routeServerId/association',
      validate('param', routeServerParam),
      validate('json', associationSchema),
      async (request) => {
        await associateRouteServer(
          context.ec2(),
          request.req.valid('param').routeServerId,
          request.req.valid('json').vpcId,
        );
        return noContent(request);
      },
    )
    .delete('/:routeServerId/association', validate('param', routeServerParam), async (request) => {
      await disassociateRouteServer(context.ec2(), request.req.valid('param').routeServerId);
      return noContent(request);
    })
    .get('/:routeServerId/endpoints', validate('param', routeServerParam), async (request) =>
      request.json({
        endpoints: await listRouteServerEndpoints(
          context.ec2(),
          request.req.valid('param').routeServerId,
        ),
      }),
    )
    .post(
      '/:routeServerId/endpoints',
      validate('param', routeServerParam),
      validate('json', createEndpointSchema),
      async (request) => {
        const { routeServerId } = request.req.valid('param');
        await requireAssociatedVpc(context.ec2(), routeServerId);
        const endpoint = await createRouteServerEndpoint(
          context.ec2(),
          routeServerId,
          request.req.valid('json'),
        );
        return request.json({ endpoint }, HTTP_CREATED);
      },
    )
    .delete(
      '/:routeServerId/endpoints/:endpointId',
      validate('param', endpointParam),
      async (request) => {
        const { routeServerId, endpointId } = request.req.valid('param');
        await deleteRouteServerEndpoint(context.ec2(), routeServerId, endpointId);
        return noContent(request);
      },
    )
    .get('/:routeServerId/peers', validate('param', routeServerParam), async (request) =>
      request.json({
        peers: await listRouteServerPeers(context.ec2(), request.req.valid('param').routeServerId),
      }),
    )
    .post(
      '/:routeServerId/peers',
      validate('param', routeServerParam),
      validate('json', createPeerSchema),
      async (request) => {
        const peer = await createRouteServerPeer(
          context.ec2(),
          request.req.valid('param').routeServerId,
          request.req.valid('json'),
        );
        return request.json({ peer }, HTTP_CREATED);
      },
    )
    .delete('/:routeServerId/peers/:peerId', validate('param', peerParam), async (request) => {
      const { routeServerId, peerId } = request.req.valid('param');
      await deleteRouteServerPeer(context.ec2(), routeServerId, peerId);
      return noContent(request);
    })
    .get('/:routeServerId/propagations', validate('param', routeServerParam), async (request) =>
      request.json({
        propagations: await listRouteServerPropagations(
          context.ec2(),
          request.req.valid('param').routeServerId,
        ),
      }),
    )
    .put(
      '/:routeServerId/propagations/:routeTableId',
      validate('param', propagationParam),
      async (request) => {
        const { routeServerId, routeTableId } = request.req.valid('param');
        await enableRouteServerPropagation(context.ec2(), routeServerId, routeTableId);
        return noContent(request);
      },
    )
    .delete(
      '/:routeServerId/propagations/:routeTableId',
      validate('param', propagationParam),
      async (request) => {
        const { routeServerId, routeTableId } = request.req.valid('param');
        await disableRouteServerPropagation(context.ec2(), routeServerId, routeTableId);
        return noContent(request);
      },
    );
}
