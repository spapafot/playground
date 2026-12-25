import { Hono } from 'hono';
import { z } from 'zod';
import { validate } from '../../../validation.js';
import type { CognitoContext } from '../cognito-context.js';
import { poolParamSchema } from '../cognito-params.js';
import {
  createReplica,
  deleteReplica,
  listReplicas,
  setReplicaStatus,
} from './replicas-service.js';

const HTTP_CREATED = 201;
/** For example eu-west-1, ap-southeast-2 or us-gov-east-1. */
const REGION_PATTERN = /^[a-z]{2}(-[a-z]+)+-\d$/;

const regionSchema = z.string().regex(REGION_PATTERN, 'Expected a Region such as eu-west-1');
const createSchema = z.object({ regionName: regionSchema });
const statusSchema = z.object({ status: z.enum(['ACTIVE', 'INACTIVE']) });
const replicaParamSchema = poolParamSchema.extend({ regionName: regionSchema });

/** Multi-Region replication: the replicas of one pool. */
export function createReplicaRoutes(context: CognitoContext): Hono {
  return new Hono()
    .get('/user-pools/:poolId/replicas', validate('param', poolParamSchema), async (c) =>
      c.json({ replicas: await listReplicas(context.cognito(), c.req.valid('param').poolId) }),
    )
    .post(
      '/user-pools/:poolId/replicas',
      validate('param', poolParamSchema),
      validate('json', createSchema),
      async (c) => {
        const replica = await createReplica(
          context.cognito(),
          c.req.valid('param').poolId,
          c.req.valid('json').regionName,
        );
        return c.json({ replica }, HTTP_CREATED);
      },
    )
    .patch(
      '/user-pools/:poolId/replicas/:regionName',
      validate('param', replicaParamSchema),
      validate('json', statusSchema),
      async (c) => {
        const { poolId, regionName } = c.req.valid('param');
        await setReplicaStatus(context.cognito(), poolId, regionName, c.req.valid('json').status);
        return c.body(null, 204);
      },
    )
    .delete(
      '/user-pools/:poolId/replicas/:regionName',
      validate('param', replicaParamSchema),
      async (c) => {
        const { poolId, regionName } = c.req.valid('param');
        await deleteReplica(context.cognito(), poolId, regionName);
        return c.body(null, 204);
      },
    );
}
