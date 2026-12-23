import { Hono } from 'hono';
import { z } from 'zod';
import { validate } from '../../../validation.js';
import { changesSchema } from '../changes-schema.js';
import { listEditSchema } from '../list-edits.js';
import type { VpcContext } from '../vpc-context.js';
import {
  nameSchema,
  subnetIdSchema,
  tagsSchema,
  transitGatewayAttachmentIdSchema,
  transitGatewayIdSchema,
  vpcIdSchema,
} from '../vpc-ids.js';
import {
  createVpcAttachment,
  deleteVpcAttachment,
  getTransitGatewayAttachment,
  listTransitGatewayAttachments,
  updateVpcAttachment,
} from './attachments-service.js';

const HTTP_CREATED = 201;
const HTTP_NO_CONTENT = 204;

const attachmentParam = z.object({ attachmentId: transitGatewayAttachmentIdSchema });

const optionsSchema = z.object({
  dnsSupport: z.boolean(),
  securityGroupReferencing: z.boolean(),
  ipv6Support: z.boolean(),
  applianceModeSupport: z.boolean(),
});

const createSchema = optionsSchema.extend({
  subnetIds: z.array(subnetIdSchema).min(1),
  name: nameSchema.optional(),
  transitGatewayId: transitGatewayIdSchema,
  vpcId: vpcIdSchema,
  tags: tagsSchema.default([]),
});

const updateSchema = changesSchema({
  ...optionsSchema.shape,
  subnetIds: listEditSchema(subnetIdSchema),
});

/** /api/vpc/transit-gateway-attachments: list, details, and create, modify, delete for VPCs. */
export function createTransitGatewayAttachmentsRoutes(context: VpcContext) {
  return new Hono()
    .get('/', async (request) =>
      request.json({
        transitGatewayAttachments: await listTransitGatewayAttachments(context.ec2()),
      }),
    )
    .post('/', validate('json', createSchema), async (request) =>
      request.json(
        {
          transitGatewayAttachment: await createVpcAttachment(
            context.ec2(),
            request.req.valid('json'),
          ),
        },
        HTTP_CREATED,
      ),
    )
    .get('/:attachmentId', validate('param', attachmentParam), async (request) =>
      request.json({
        transitGatewayAttachment: await getTransitGatewayAttachment(
          context.ec2(),
          request.req.valid('param').attachmentId,
        ),
      }),
    )
    .patch(
      '/:attachmentId',
      validate('param', attachmentParam),
      validate('json', updateSchema),
      async (request) => {
        await updateVpcAttachment(
          context.ec2(),
          request.req.valid('param').attachmentId,
          request.req.valid('json'),
        );
        return request.body(null, HTTP_NO_CONTENT);
      },
    )
    .delete('/:attachmentId', validate('param', attachmentParam), async (request) => {
      await deleteVpcAttachment(context.ec2(), request.req.valid('param').attachmentId);
      return request.body(null, HTTP_NO_CONTENT);
    });
}
