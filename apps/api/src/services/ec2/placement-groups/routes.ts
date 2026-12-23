import { Hono } from 'hono';
import { z } from 'zod';
import { validate } from '../../../validation.js';
import type { Ec2Context } from '../ec2-context.js';
import { tagListSchema } from '../security-groups/network-security-helpers.js';
import { createPlacementGroupsService } from './placement-groups-service.js';

const MAX_NAME_LENGTH = 255;
const ASCII_PATTERN = /^[\x20-\x7e]+$/;
const GROUP_ID_PATTERN = /^pg-[0-9a-f]+$/;
// EC2 allows 1 to 7 partitions per placement group
const MIN_PARTITIONS = 1;
const MAX_PARTITIONS = 7;

const groupNameSchema = z.string().trim().min(1).max(MAX_NAME_LENGTH).regex(ASCII_PATTERN);

const groupParam = z.object({ groupName: groupNameSchema });

const createSchema = z.object({
  groupName: groupNameSchema,
  strategy: z.enum(['cluster', 'spread', 'partition', 'precision-time']),
  spreadLevel: z.enum(['rack']).optional(),
  partitionCount: z.number().int().min(MIN_PARTITIONS).max(MAX_PARTITIONS).optional(),
  parentGroupId: z.string().regex(GROUP_ID_PATTERN).optional(),
  tags: tagListSchema,
});

export function createPlacementGroupsRoutes(clients: Ec2Context) {
  const service = createPlacementGroupsService(clients.ec2);
  return new Hono()
    .get('/', async (context) =>
      context.json({ placementGroups: await service.listPlacementGroups() }),
    )
    .post('/', validate('json', createSchema), async (context) =>
      context.json(
        { placementGroup: await service.createPlacementGroup(context.req.valid('json')) },
        201,
      ),
    )
    .delete('/:groupName', validate('param', groupParam), async (context) => {
      await service.deletePlacementGroup(context.req.valid('param').groupName);
      return context.body(null, 204);
    });
}
