import {
  EndpointIpAddressType,
  TrafficIpAddressType,
  TransportProtocol,
} from '@aws-sdk/client-ec2';
import { type Context, Hono } from 'hono';
import { z } from 'zod';
import { validate } from '../../../validation.js';
import { changesSchema } from '../changes-schema.js';
import { listEditSchema } from '../list-edits.js';
import type { VpcContext } from '../vpc-context.js';
import {
  clientVpnAssociationIdSchema,
  clientVpnEndpointIdSchema,
  ipv4CidrSchema,
  nameSchema,
  securityGroupIdSchema,
  subnetIdSchema,
  tagsSchema,
  vpcIdSchema,
} from '../vpc-ids.js';
import {
  addAuthorizationRule,
  createClientVpnRoute,
  deleteClientVpnRoute,
  listAuthorizationRules,
  listClientVpnRoutes,
  removeAuthorizationRule,
} from './access-service.js';
import {
  createClientVpnEndpoint,
  deleteClientVpnEndpoint,
  exportClientConfiguration,
  getClientVpnEndpoint,
  listClientVpnEndpoints,
  modifyClientVpnEndpoint,
} from './endpoints-service.js';
import { createQuickstartEndpoint } from './quickstart-service.js';
import {
  applySecurityGroups,
  associateTargetNetwork,
  disassociateTargetNetwork,
  listTargetNetworks,
} from './target-networks-service.js';

const HTTP_CREATED = 201;
const HTTP_NO_CONTENT = 204;
const MAX_DESCRIPTION_LENGTH = 255;
const MAX_BANNER_LENGTH = 1400;
const MAX_LOG_NAME_LENGTH = 512;
const MAX_GROUP_ID_LENGTH = 256;
const MAX_DNS_SERVERS = 2;
const VPN_PORTS = [443, 1194];
const SESSION_TIMEOUT_HOURS = [8, 10, 12, 24];
/** The target of a route between the clients of the endpoint. */
const LOCAL_TARGET = 'local';

const endpointParam = z.object({ endpointId: clientVpnEndpointIdSchema });
const associationParam = endpointParam.extend({ associationId: clientVpnAssociationIdSchema });

const certificateArnSchema = z
  .string()
  .regex(/^arn:[\w-]+:acm:[\w-]+:\d{12}:certificate\/.+$/, 'Expected the ARN of a certificate');
const samlProviderArnSchema = z
  .string()
  .regex(/^arn:[\w-]+:iam::\d{12}:saml-provider\/.+$/, 'Expected the ARN of a SAML provider');
const handlerArnSchema = z
  .string()
  .regex(
    /^arn:[\w-]+:lambda:[\w-]+:\d{12}:function:AWSClientVPN-.+$/,
    'Expected the ARN of a function whose name begins with AWSClientVPN-',
  );
const descriptionTextSchema = z.string().trim().max(MAX_DESCRIPTION_LENGTH);
const descriptionSchema = descriptionTextSchema.default('');
const dnsServersSchema = z.array(z.union([z.ipv4(), z.ipv6()])).max(MAX_DNS_SERVERS);

function oneOf(values: readonly number[]) {
  return z.number().refine((value) => values.includes(value), `Expected ${values.join(', ')}`);
}

const connectionLogSchema = z.object({
  logGroupName: z.string().trim().min(1).max(MAX_LOG_NAME_LENGTH),
  logStreamName: z.string().trim().min(1).max(MAX_LOG_NAME_LENGTH).nullable(),
});

const settingsSchema = z.object({
  description: descriptionSchema,
  serverCertificateArn: certificateArnSchema,
  connectionLog: connectionLogSchema.nullable(),
  clientConnectHandlerArn: handlerArnSchema.nullable(),
  dnsServers: dnsServersSchema,
  splitTunnel: z.boolean(),
  vpcId: vpcIdSchema.nullable(),
  securityGroupIds: z.array(securityGroupIdSchema),
  vpnPort: oneOf(VPN_PORTS),
  sessionTimeoutHours: oneOf(SESSION_TIMEOUT_HOURS),
  disconnectOnSessionTimeout: z.boolean(),
  loginBanner: z.string().trim().min(1).max(MAX_BANNER_LENGTH).nullable(),
  clientRouteEnforcement: z.boolean(),
});

const GROUPS_NEED_VPC = {
  message: 'Security groups need a VPC',
  path: ['securityGroupIds'],
};

function hasVpcForGroups(settings: { vpcId: string | null; securityGroupIds: string[] }): boolean {
  return settings.vpcId !== null || settings.securityGroupIds.length === 0;
}

const createSchema = settingsSchema
  .extend({
    name: nameSchema.optional(),
    clientCidrBlock: ipv4CidrSchema,
    endpointIpAddressType: z.enum(EndpointIpAddressType),
    trafficIpAddressType: z.enum(TrafficIpAddressType),
    transportProtocol: z.enum(TransportProtocol),
    clientCertificateArn: certificateArnSchema.nullable(),
    samlProviderArn: samlProviderArnSchema.nullable(),
    tags: tagsSchema.default([]),
  })
  .refine(hasVpcForGroups, GROUPS_NEED_VPC)
  .refine(
    ({ clientCertificateArn, samlProviderArn }) => clientCertificateArn ?? samlProviderArn,
    'Choose at least one authentication method',
  );
const securityGroupsSchema = z.object({ securityGroupIds: listEditSchema(securityGroupIdSchema) });
const modifySchema = changesSchema({
  ...settingsSchema.shape,
  description: descriptionTextSchema,
  /** While connections are logged, the log group or the stream can change alone. */
  connectionLog: connectionLogSchema.partial().nullable(),
  securityGroupIds: listEditSchema(securityGroupIdSchema),
  /** `previous` holds the servers that the page showed when it opened. */
  dnsServers: z.object({ servers: dnsServersSchema, previous: z.array(z.string()) }),
});
const quickstartSchema = z.object({
  name: nameSchema.optional(),
  clientCidrBlock: ipv4CidrSchema,
  vpcId: vpcIdSchema,
  subnetIds: z.array(subnetIdSchema).min(1),
  serverCertificateArn: certificateArnSchema,
  tags: tagsSchema.default([]),
});

const associateSchema = z.object({ subnetId: subnetIdSchema });
const routeKeySchema = z.object({
  destinationCidrBlock: ipv4CidrSchema,
  targetSubnetId: z.union([z.literal(LOCAL_TARGET), subnetIdSchema]),
});
const routeSchema = routeKeySchema.extend({ description: descriptionSchema });
const accessGroupIdSchema = z.string().trim().min(1).max(MAX_GROUP_ID_LENGTH);
const ruleSchema = z.object({
  destinationCidrBlock: ipv4CidrSchema,
  accessGroupId: accessGroupIdSchema.nullable(),
  description: descriptionSchema,
});
const ruleQuery = z.object({
  destinationCidrBlock: ipv4CidrSchema,
  /** Left out for the rule of all users. */
  accessGroupId: accessGroupIdSchema.optional(),
});

function noContent(request: Context) {
  return request.body(null, HTTP_NO_CONTENT);
}

/** /api/vpc/client-vpn-endpoints: the endpoints, and what the tabs of one show. */
export function createClientVpnEndpointsRoutes(context: VpcContext) {
  return new Hono()
    .get('/', async (request) =>
      request.json({ clientVpnEndpoints: await listClientVpnEndpoints(context.ec2()) }),
    )
    .post('/', validate('json', createSchema), async (request) => {
      const clientVpnEndpoint = await createClientVpnEndpoint(
        context.ec2(),
        request.req.valid('json'),
      );
      return request.json({ clientVpnEndpoint }, HTTP_CREATED);
    })
    .post('/quickstart', validate('json', quickstartSchema), async (request) => {
      const clientVpnEndpoint = await createQuickstartEndpoint(
        context.ec2(),
        request.req.valid('json'),
      );
      return request.json({ clientVpnEndpoint }, HTTP_CREATED);
    })
    .get('/:endpointId', validate('param', endpointParam), async (request) =>
      request.json({
        clientVpnEndpoint: await getClientVpnEndpoint(
          context.ec2(),
          request.req.valid('param').endpointId,
        ),
      }),
    )
    .patch(
      '/:endpointId',
      validate('param', endpointParam),
      validate('json', modifySchema),
      async (request) => {
        const { endpointId } = request.req.valid('param');
        await modifyClientVpnEndpoint(context.ec2(), endpointId, request.req.valid('json'));
        return noContent(request);
      },
    )
    .delete('/:endpointId', validate('param', endpointParam), async (request) => {
      await deleteClientVpnEndpoint(context.ec2(), request.req.valid('param').endpointId);
      return noContent(request);
    })
    .get('/:endpointId/client-configuration', validate('param', endpointParam), async (request) =>
      request.json({
        clientConfiguration: await exportClientConfiguration(
          context.ec2(),
          request.req.valid('param').endpointId,
        ),
      }),
    )
    .get('/:endpointId/target-networks', validate('param', endpointParam), async (request) =>
      request.json({
        targetNetworks: await listTargetNetworks(
          context.ec2(),
          request.req.valid('param').endpointId,
        ),
      }),
    )
    .post(
      '/:endpointId/target-networks',
      validate('param', endpointParam),
      validate('json', associateSchema),
      async (request) => {
        const client = context.ec2();
        const endpoint = await getClientVpnEndpoint(client, request.req.valid('param').endpointId);
        await associateTargetNetwork(client, endpoint, request.req.valid('json').subnetId);
        return noContent(request);
      },
    )
    .delete(
      '/:endpointId/target-networks/:associationId',
      validate('param', associationParam),
      async (request) => {
        const { endpointId, associationId } = request.req.valid('param');
        await disassociateTargetNetwork(context.ec2(), endpointId, associationId);
        return noContent(request);
      },
    )
    .put(
      '/:endpointId/security-groups',
      validate('param', endpointParam),
      validate('json', securityGroupsSchema),
      async (request) => {
        const client = context.ec2();
        const { endpointId } = request.req.valid('param');
        const endpoint = await getClientVpnEndpoint(client, endpointId);
        await applySecurityGroups(client, endpoint, request.req.valid('json').securityGroupIds);
        return noContent(request);
      },
    )
    .get('/:endpointId/routes', validate('param', endpointParam), async (request) =>
      request.json({
        routes: await listClientVpnRoutes(context.ec2(), request.req.valid('param').endpointId),
      }),
    )
    .post(
      '/:endpointId/routes',
      validate('param', endpointParam),
      validate('json', routeSchema),
      async (request) => {
        const { endpointId } = request.req.valid('param');
        await createClientVpnRoute(context.ec2(), endpointId, request.req.valid('json'));
        return noContent(request);
      },
    )
    .delete(
      '/:endpointId/routes',
      validate('param', endpointParam),
      validate('query', routeKeySchema),
      async (request) => {
        const { endpointId } = request.req.valid('param');
        await deleteClientVpnRoute(context.ec2(), endpointId, request.req.valid('query'));
        return noContent(request);
      },
    )
    .get('/:endpointId/authorization-rules', validate('param', endpointParam), async (request) =>
      request.json({
        authorizationRules: await listAuthorizationRules(
          context.ec2(),
          request.req.valid('param').endpointId,
        ),
      }),
    )
    .post(
      '/:endpointId/authorization-rules',
      validate('param', endpointParam),
      validate('json', ruleSchema),
      async (request) => {
        const { endpointId } = request.req.valid('param');
        await addAuthorizationRule(context.ec2(), endpointId, request.req.valid('json'));
        return noContent(request);
      },
    )
    .delete(
      '/:endpointId/authorization-rules',
      validate('param', endpointParam),
      validate('query', ruleQuery),
      async (request) => {
        const { destinationCidrBlock, accessGroupId = null } = request.req.valid('query');
        await removeAuthorizationRule(context.ec2(), request.req.valid('param').endpointId, {
          destinationCidrBlock,
          accessGroupId,
        });
        return noContent(request);
      },
    );
}
