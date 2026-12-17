import { z } from 'zod';
import { listKeysUnder } from '../objects/object-listing.js';
import type { ObjectRef } from '../objects/object-ref.js';
import { isAwsError } from '../s3-common.js';
import type { S3Context } from '../s3-context.js';

const CONCURRENT_OBJECTS = 8;

/** What an action applies to: objects, versions of them, and everything under folders. */
export const actionTargetsSchema = z
  .object({
    objects: z
      .array(z.object({ key: z.string().min(1), versionId: z.string().min(1).optional() }))
      .default([]),
    prefixes: z.array(z.string().min(1)).default([]),
  })
  .refine((targets) => targets.objects.length + targets.prefixes.length > 0, {
    message: 'Provide at least one object or prefix',
  });

export type ActionTargets = z.infer<typeof actionTargetsSchema>;

export interface ActionFailure {
  key: string;
  message: string;
}

export interface ActionResult {
  succeededCount: number;
  failed: ActionFailure[];
}

export async function resolveTargets(
  context: S3Context,
  bucket: string,
  targets: ActionTargets,
): Promise<ObjectRef[]> {
  const objects: ObjectRef[] = targets.objects.map((object) => ({ bucket, ...object }));
  for (const prefix of targets.prefixes) {
    const found = await listKeysUnder(context, bucket, prefix);
    objects.push(...found.map(({ key }) => ({ bucket, key })));
  }
  return objects;
}

function describeError(error: unknown): string {
  // HeadObject has no body to explain itself with
  if (isAwsError(error, 'NotFound')) return 'The object does not exist.';
  return error instanceof Error ? error.message : String(error);
}

/** Applies an action to every object; one that fails doesn't stop the others. */
export async function runForEach(
  objects: ObjectRef[],
  action: (object: ObjectRef) => Promise<void>,
): Promise<ActionResult> {
  const failed: ActionFailure[] = [];
  for (let start = 0; start < objects.length; start += CONCURRENT_OBJECTS) {
    const batch = objects.slice(start, start + CONCURRENT_OBJECTS);
    await Promise.all(
      batch.map(async (object) => {
        try {
          await action(object);
        } catch (error) {
          failed.push({ key: object.key, message: describeError(error) });
        }
      }),
    );
  }
  return { succeededCount: objects.length - failed.length, failed };
}
