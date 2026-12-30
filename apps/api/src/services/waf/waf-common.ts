import type { Scope, WAFV2Client } from '@aws-sdk/client-wafv2';
import { z } from 'zod';

export type GetWafClient = () => WAFV2Client;

export const SCOPES: readonly Scope[] = ['REGIONAL', 'CLOUDFRONT'];
const LIST_LIMIT = 100;

/** The scope as ARNs and addresses write it. */
export type ScopeSegment = 'regional' | 'global';

const SCOPE_OF_SEGMENT: Readonly<Record<ScopeSegment, Scope>> = {
  regional: 'REGIONAL',
  global: 'CLOUDFRONT',
};

/** What WAF needs to find one web ACL, rule group, IP set or regex pattern set. */
export interface WafKey {
  scope: Scope;
  name: string;
  id: string;
}

/** The path parameters of a route about one of them. */
export const wafKeyParamSchema = z.object({
  scope: z.enum(['regional', 'global']).transform((segment) => SCOPE_OF_SEGMENT[segment]),
  name: z.string().min(1),
  id: z.string().min(1),
});

export const scopeSchema = z.enum(['REGIONAL', 'CLOUDFRONT']);
export const nameSchema = z
  .string()
  .regex(/^[\w-]{1,128}$/, 'Use 1 to 128 letters, numbers, hyphens and underscores');
/** WAF allows more in the name of a metric than in other names. */
export const metricNameSchema = z
  .string()
  .regex(/^[\w#:./-]{1,255}$/, 'Use 1 to 255 letters, numbers and # : . / - _');
export const descriptionSchema = z.string().max(256).nullable();

/** The members of a request that name the resource. */
export function toKeyInput({ scope, name, id }: WafKey) {
  return { Scope: scope, Name: name, Id: id };
}

/** WAF refuses an empty description, and answers with one when there is none. */
export function toDescriptionInput(description: string | null | undefined): string | undefined {
  return description || undefined;
}

interface Page<Item> {
  items: readonly Item[] | undefined;
  nextMarker: string | undefined;
}

/** Reads every page. */
export async function listAllPages<Item>(
  readPage: (page: { Limit: number; NextMarker: string | undefined }) => Promise<Page<Item>>,
): Promise<Item[]> {
  const all: Item[] = [];
  let marker: string | undefined;
  do {
    const { items = [], nextMarker } = await readPage({ Limit: LIST_LIMIT, NextMarker: marker });
    all.push(...items);
    // The emulator sends a marker with the last page too, so a short page ends the list
    marker = items.length < LIST_LIMIT ? undefined : nextMarker;
  } while (marker);
  return all;
}

/** What `read` answers for both scopes, the Regional ones first. */
export async function forBothScopes<Item>(
  read: (scope: Scope) => Promise<Item[]>,
): Promise<Item[]> {
  return (await Promise.all(SCOPES.map(read))).flat();
}

/** A copy without some members, such as those that an update doesn't take. */
export function withoutMembers<Value extends object, Name extends keyof Value>(
  value: Value,
  names: readonly Name[],
): Omit<Value, Name> {
  const copy: Partial<Value> = { ...value };
  for (const name of names) delete copy[name];
  return copy as Omit<Value, Name>;
}

function hasErrorName(error: unknown, name: string): boolean {
  return error instanceof Error && error.name === name;
}

export function isNonexistentItem(error: unknown): boolean {
  return hasErrorName(error, 'WAFNonexistentItemException');
}

/** Somebody else saved between the read and the write of a save. */
export function isStaleLockToken(error: unknown): boolean {
  return hasErrorName(error, 'WAFOptimisticLockException');
}
