import { Hono } from 'hono';
import { z } from 'zod';
import { validate } from '../../../validation.js';
import type { VpcContext } from '../vpc-context.js';
import { ipv4AddressSchema, vpnConnectionIdSchema } from '../vpc-ids.js';
import {
  connectionOptionsSchema,
  createVpnConnectionSchema,
  staticRoutesSchema,
  tunnelSettingsSchema,
} from './vpn-connection-schemas.js';
import {
  createVpnConnection,
  deleteVpnConnection,
  getVpnConfiguration,
  getVpnConnection,
  listVpnConnections,
  renewTunnelCertificate,
  saveStaticRoutes,
  updateConnectionOptions,
  updateTunnel,
} from './vpn-connections-service.js';

const HTTP_CREATED = 201;
const HTTP_NO_CONTENT = 204;

const connectionParam = z.object({ connectionId: vpnConnectionIdSchema });
const tunnelParam = connectionParam.extend({ outsideIpAddress: ipv4AddressSchema });

/** /api/vpc/vpn-connections: list, details, create, configuration, routes, options, delete. */
export function createVpnConnectionsRoutes(context: VpcContext) {
  return new Hono()
    .get('/', async (request) =>
      request.json({ vpnConnections: await listVpnConnections(context.ec2()) }),
    )
    .post('/', validate('json', createVpnConnectionSchema), async (request) =>
      request.json(
        { vpnConnection: await createVpnConnection(context.ec2(), request.req.valid('json')) },
        HTTP_CREATED,
      ),
    )
    .get('/:connectionId', validate('param', connectionParam), async (request) =>
      request.json({
        vpnConnection: await getVpnConnection(
          context.ec2(),
          request.req.valid('param').connectionId,
        ),
      }),
    )
    .get('/:connectionId/configuration', validate('param', connectionParam), async (request) =>
      request.json({
        configuration: await getVpnConfiguration(
          context.ec2(),
          request.req.valid('param').connectionId,
        ),
      }),
    )
    .put(
      '/:connectionId/static-routes',
      validate('param', connectionParam),
      validate('json', staticRoutesSchema),
      async (request) => {
        const { connectionId } = request.req.valid('param');
        const { cidrBlocks, previousCidrBlocks } = request.req.valid('json');
        await saveStaticRoutes(context.ec2(), connectionId, cidrBlocks, previousCidrBlocks);
        return request.body(null, HTTP_NO_CONTENT);
      },
    )
    .patch(
      '/:connectionId/options',
      validate('param', connectionParam),
      validate('json', connectionOptionsSchema),
      async (request) => {
        await updateConnectionOptions(
          context.ec2(),
          request.req.valid('param').connectionId,
          request.req.valid('json'),
        );
        return request.body(null, HTTP_NO_CONTENT);
      },
    )
    .patch(
      '/:connectionId/tunnels/:outsideIpAddress',
      validate('param', tunnelParam),
      validate('json', tunnelSettingsSchema),
      async (request) => {
        const { connectionId, outsideIpAddress } = request.req.valid('param');
        await updateTunnel(
          context.ec2(),
          connectionId,
          outsideIpAddress,
          request.req.valid('json'),
        );
        return request.body(null, HTTP_NO_CONTENT);
      },
    )
    .post(
      '/:connectionId/tunnels/:outsideIpAddress/certificate',
      validate('param', tunnelParam),
      async (request) => {
        const { connectionId, outsideIpAddress } = request.req.valid('param');
        await renewTunnelCertificate(context.ec2(), connectionId, outsideIpAddress);
        return request.body(null, HTTP_NO_CONTENT);
      },
    )
    .delete('/:connectionId', validate('param', connectionParam), async (request) => {
      await deleteVpnConnection(context.ec2(), request.req.valid('param').connectionId);
      return request.body(null, HTTP_NO_CONTENT);
    });
}
