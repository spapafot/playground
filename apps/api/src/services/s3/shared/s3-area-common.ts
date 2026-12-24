import { z } from 'zod';
import { assertLoadedPolicy } from '../../shared/loaded-state.js';

const MAX_TAG_COUNT = 50;
const MAX_TAG_KEY_LENGTH = 128;
const MAX_TAG_VALUE_LENGTH = 256;
const MAX_POLICY_LENGTH = 350_000;

export type TagMap = Record<string, string>;

/** The { Key, Value } tags of S3 and S3 Control. */
interface S3Tag {
  Key: string | undefined;
  Value: string | undefined;
}

export const tagMapSchema = z
  .record(z.string().trim().min(1).max(MAX_TAG_KEY_LENGTH), z.string().max(MAX_TAG_VALUE_LENGTH))
  .refine((tags) => Object.keys(tags).length <= MAX_TAG_COUNT, {
    message: `Up to ${MAX_TAG_COUNT} tags`,
  });

export const tagsBodySchema = z.object({
  tags: tagMapSchema,
  /** The tags as the page last read them. */
  loaded: z.record(z.string(), z.string()).optional(),
});

/** A policy document as text. The emulator checks its content. */
export const policyTextSchema = z.string().trim().min(1).max(MAX_POLICY_LENGTH);

export const policyBodySchema = z.object({
  policy: policyTextSchema,
  /** The policy as the page last read it, null for none. */
  loaded: z.string().nullable().optional(),
});

/** Every service here replaces the whole policy, so one that the page did not know stays. */
export async function assertPolicyUnchanged(
  subject: string,
  loaded: string | null | undefined,
  readPolicy: () => Promise<string | null>,
): Promise<void> {
  if (loaded === undefined) return;
  assertLoadedPolicy(subject, loaded, await readPolicy());
}

export function toIso(date: Date | undefined): string | null {
  return date ? date.toISOString() : null;
}

export function fromS3Tags(tags: readonly S3Tag[] | undefined): TagMap {
  return Object.fromEntries((tags ?? []).map((tag) => [tag.Key ?? '', tag.Value ?? '']));
}

export function toS3Tags(tags: TagMap): { Key: string; Value: string }[] {
  return Object.entries(tags).map(([Key, Value]) => ({ Key, Value }));
}

/** Tags for a create call, left out when there are none. */
export function toOptionalS3Tags(tags: TagMap | undefined) {
  const s3Tags = toS3Tags(tags ?? {});
  return s3Tags.length > 0 ? s3Tags : undefined;
}

/** An error the global handler maps to 404, for a call that answers a missing resource with 400. */
export function notFound(name: string, message: string): Error {
  return Object.assign(new Error(message), { name, $metadata: { httpStatusCode: 404 } });
}

export function hasErrorName(error: unknown, name: string): boolean {
  return error instanceof Error && error.name === name;
}

/**
 * Runs a read whose "never configured" answer is an error (NoSuchAccessPointPolicy, for example)
 * and turns that one error into null.
 */
export async function nullWhenMissing<Value>(
  load: () => Promise<Value>,
  isMissing: (error: unknown) => boolean,
): Promise<Value | null> {
  try {
    return await load();
  } catch (error) {
    if (isMissing(error)) return null;
    throw error;
  }
}

/** Collects every page of a list operation. */
export async function collectPages<Item>(
  loadPage: (token: string | undefined) => Promise<{
    items: readonly Item[] | undefined;
    nextToken: string | undefined;
  }>,
): Promise<Item[]> {
  const items: Item[] = [];
  let token: string | undefined;
  do {
    const page = await loadPage(token);
    items.push(...(page.items ?? []));
    token = page.nextToken;
  } while (token);
  return items;
}
