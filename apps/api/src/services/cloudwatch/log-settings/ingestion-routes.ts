import { Hono } from 'hono';
import { z } from 'zod';
import { validate } from '../../../validation.js';
import type { IngestionService } from './ingestion-service.js';

/** CloudWatch Logs' own rule for the endpoint id. */
const VPC_ENDPOINT_ID_PATTERN = /^vpce-[0-9a-f]{1,64}$/;

const bearerTokenSchema = z.object({ enabled: z.boolean() });
const syslogSchema = z.object({
  vpcEndpointId: z
    .string()
    .trim()
    .regex(VPC_ENDPOINT_ID_PATTERN, 'Choose a VPC endpoint (vpce- followed by its id).'),
});

export function createIngestionRoutes(service: IngestionService) {
  return new Hono()
    .put(
      '/log-groups/:name/bearer-token-authentication',
      validate('json', bearerTokenSchema),
      async (context) => {
        await service.setBearerTokenAuthentication(
          context.req.param('name'),
          context.req.valid('json').enabled,
        );
        return context.body(null, 204);
      },
    )
    .get('/log-groups/:name/syslog-configurations', async (context) =>
      context.json({
        syslogConfigurations: await service.listSyslogConfigurations(context.req.param('name')),
      }),
    )
    .post(
      '/log-groups/:name/syslog-configurations',
      validate('json', syslogSchema),
      async (context) => {
        await service.addSyslogConfiguration(
          context.req.param('name'),
          context.req.valid('json').vpcEndpointId,
        );
        return context.body(null, 204);
      },
    )
    .delete('/log-groups/:name/syslog-configurations/:endpoint', async (context) => {
      await service.removeSyslogConfiguration(
        context.req.param('name'),
        context.req.param('endpoint'),
      );
      return context.body(null, 204);
    })
    .get('/vpc-endpoints', async (context) =>
      context.json({ vpcEndpoints: await service.listVpcEndpoints() }),
    );
}
