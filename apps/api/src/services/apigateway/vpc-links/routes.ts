import { Hono } from 'hono';
import { z } from 'zod';
import { validate } from '../../../validation.js';
import { tagsSchema } from '../common-schemas.js';
import type { VpcLinksService } from './vpc-links-service.js';

const MAX_NAME_LENGTH = 128;
const MAX_DESCRIPTION_LENGTH = 1024;
/** API Gateway allows one network load balancer per REST VPC link. */
const MAX_REST_TARGETS = 1;
const LOAD_BALANCER_ARN_PATTERN =
  /^arn:aws[a-z-]*:elasticloadbalancing:[a-z0-9-]+:\d{12}:loadbalancer\/net\/.+$/;
const SUBNET_ID_PATTERN = /^subnet-[0-9a-f]+$/;
const SECURITY_GROUP_ID_PATTERN = /^sg-[0-9a-f]+$/;

const name = z.string().trim().min(1, 'Enter a name').max(MAX_NAME_LENGTH);
const description = z.string().max(MAX_DESCRIPTION_LENGTH);

export const createRestVpcLinkSchema = z.object({
  name,
  description,
  targetArns: z
    .array(z.string().regex(LOAD_BALANCER_ARN_PATTERN, 'Choose a network load balancer'))
    .length(MAX_REST_TARGETS, 'Choose one network load balancer'),
  tags: tagsSchema.shape.tags,
});

/** Only the fields that change. */
export const updateRestVpcLinkSchema = z.object({
  name: name.optional(),
  description: description.optional(),
});

export const createHttpVpcLinkSchema = z.object({
  name,
  subnetIds: z
    .array(z.string().regex(SUBNET_ID_PATTERN, 'Enter a subnet ID'))
    .min(1, 'Choose at least one subnet'),
  securityGroupIds: z.array(
    z.string().regex(SECURITY_GROUP_ID_PATTERN, 'Enter a security group ID'),
  ),
  tags: tagsSchema.shape.tags,
});

export const updateHttpVpcLinkSchema = z.object({ name });

/** VPC links of REST APIs (/vpc-links/rest) and HTTP APIs (/vpc-links/http). */
export function createVpcLinkRoutes(service: VpcLinksService) {
  return new Hono()
    .get('/network', async (context) => context.json({ network: await service.getNetwork() }))
    .get('/rest', async (context) => context.json({ vpcLinks: await service.listRestVpcLinks() }))
    .post('/rest', validate('json', createRestVpcLinkSchema), async (context) => {
      const vpcLink = await service.createRestVpcLink(context.req.valid('json'));
      return context.json({ vpcLink }, 201);
    })
    .patch('/rest/:vpcLinkId', validate('json', updateRestVpcLinkSchema), async (context) => {
      const vpcLink = await service.updateRestVpcLink(
        context.req.param('vpcLinkId'),
        context.req.valid('json'),
      );
      return context.json({ vpcLink });
    })
    .delete('/rest/:vpcLinkId', async (context) => {
      await service.deleteRestVpcLink(context.req.param('vpcLinkId'));
      return context.body(null, 204);
    })
    .get('/http', async (context) => context.json({ vpcLinks: await service.listHttpVpcLinks() }))
    .post('/http', validate('json', createHttpVpcLinkSchema), async (context) => {
      const vpcLink = await service.createHttpVpcLink(context.req.valid('json'));
      return context.json({ vpcLink }, 201);
    })
    .patch('/http/:vpcLinkId', validate('json', updateHttpVpcLinkSchema), async (context) => {
      const vpcLink = await service.updateHttpVpcLink(
        context.req.param('vpcLinkId'),
        context.req.valid('json').name,
      );
      return context.json({ vpcLink });
    })
    .delete('/http/:vpcLinkId', async (context) => {
      await service.deleteHttpVpcLink(context.req.param('vpcLinkId'));
      return context.body(null, 204);
    });
}
