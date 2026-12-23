import { Hono } from 'hono';
import { z } from 'zod';
import { validate } from '../../../validation.js';
import type { VpcContext } from '../vpc-context.js';
import { encryptionControlIdSchema, nameSchema, tagsSchema, vpcIdSchema } from '../vpc-ids.js';
import {
  addEncryptionControl,
  deleteEncryptionControl,
  ENCRYPTION_EXCLUSION_TYPES,
  getEncryptionControl,
  listBlockingResources,
  listEncryptionControls,
  modifyEncryptionControl,
  toEncryptionControlDetail,
} from './encryption-controls-service.js';

const HTTP_CREATED = 201;
const HTTP_NO_CONTENT = 204;

const controlParam = z.object({ controlId: encryptionControlIdSchema });

const createSchema = z.object({
  vpcId: vpcIdSchema,
  name: nameSchema.optional(),
  tags: tagsSchema.default([]),
});

const exclusionsSchema = z.array(z.enum(ENCRYPTION_EXCLUSION_TYPES));

const modifySchema = z.discriminatedUnion('mode', [
  z.object({ mode: z.literal('monitor') }),
  z.object({
    mode: z.literal('enforce'),
    exclusions: exclusionsSchema.default([]),
    previousExclusions: exclusionsSchema,
  }),
]);

/** /api/vpc/encryption-controls: the VPC encryption controls and what blocks Enforce mode. */
export function createEncryptionControlsRoutes(context: VpcContext) {
  return new Hono()
    .get('/', async (request) => {
      const controls = await listEncryptionControls(context.ec2());
      return request.json({ encryptionControls: controls.map(toEncryptionControlDetail) });
    })
    .post('/', validate('json', createSchema), async (request) => {
      const encryptionControl = await addEncryptionControl(
        context.ec2(),
        request.req.valid('json'),
      );
      return request.json({ encryptionControl }, HTTP_CREATED);
    })
    .get('/:controlId', validate('param', controlParam), async (request) =>
      request.json({
        encryptionControl: await getEncryptionControl(
          context.ec2(),
          request.req.valid('param').controlId,
        ),
      }),
    )
    .get('/:controlId/blocking-resources', validate('param', controlParam), async (request) =>
      request.json({
        blockingResources: await listBlockingResources(
          context.ec2(),
          request.req.valid('param').controlId,
        ),
      }),
    )
    .put(
      '/:controlId',
      validate('param', controlParam),
      validate('json', modifySchema),
      async (request) => {
        await modifyEncryptionControl(
          context.ec2(),
          request.req.valid('param').controlId,
          request.req.valid('json'),
        );
        return request.body(null, HTTP_NO_CONTENT);
      },
    )
    .delete('/:controlId', validate('param', controlParam), async (request) => {
      await deleteEncryptionControl(context.ec2(), request.req.valid('param').controlId);
      return request.body(null, HTTP_NO_CONTENT);
    });
}
