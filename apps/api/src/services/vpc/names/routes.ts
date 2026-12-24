import { CreateTagsCommand, DeleteTagsCommand, type EC2Client } from '@aws-sdk/client-ec2';
import { Hono } from 'hono';
import { z } from 'zod';
import { validate } from '../../../validation.js';
import type { VpcContext } from '../vpc-context.js';
import { nameSchema, taggedResourceIdSchema } from '../vpc-ids.js';
import { NAME_TAG_KEY } from '../vpc-tags.js';

const resourceParam = z.object({ resourceId: taggedResourceIdSchema });
const nameBody = z.object({ name: nameSchema });

/** Touches the Name tag alone, so a change of another tag at the same time is never lost. */
async function setName(client: EC2Client, resourceId: string, name: string): Promise<void> {
  const Resources = [resourceId];
  await (name === ''
    ? client.send(new DeleteTagsCommand({ Resources, Tags: [{ Key: NAME_TAG_KEY }] }))
    : client.send(
        new CreateTagsCommand({ Resources, Tags: [{ Key: NAME_TAG_KEY, Value: name }] }),
      ));
}

/** The name of any VPC resource, which its list edits in place. */
export function createNamesRoutes({ ec2 }: VpcContext) {
  return new Hono().put(
    '/:resourceId',
    validate('param', resourceParam),
    validate('json', nameBody),
    async (context) => {
      await setName(ec2(), context.req.valid('param').resourceId, context.req.valid('json').name);
      return context.body(null, 204);
    },
  );
}
