import type {
  StorageLensGroupAndOperator,
  StorageLensGroupFilter,
} from '@aws-sdk/client-s3-control';
import { z } from 'zod';

const MAX_TAG_KEY_LENGTH = 128;
const MAX_TAG_VALUE_LENGTH = 256;

const rangeSchema = z
  .object({ min: z.number().int().min(0).optional(), max: z.number().int().min(1).optional() })
  .refine(({ min, max }) => min !== undefined || max !== undefined, {
    message: 'Give a minimum, a maximum or both',
  })
  .refine(({ min, max }) => min === undefined || max === undefined || min < max, {
    message: 'The minimum must be below the maximum',
  });

/**
 * The objects a Storage Lens group matches. Empty lists and null ranges are conditions
 * that the group doesn't use; with more than one condition, the operator joins them.
 */
export const groupFilterSchema = z
  .object({
    operator: z.enum(['and', 'or']),
    prefixes: z.array(z.string().min(1)),
    suffixes: z.array(z.string().min(1)),
    tags: z.array(
      z.object({
        key: z.string().min(1).max(MAX_TAG_KEY_LENGTH),
        value: z.string().max(MAX_TAG_VALUE_LENGTH),
      }),
    ),
    /** Days since the object was created. */
    objectAge: rangeSchema.nullable(),
    /** Bytes. */
    objectSize: rangeSchema.nullable(),
  })
  .refine(
    ({ prefixes, suffixes, tags, objectAge, objectSize }) =>
      prefixes.length + suffixes.length + tags.length > 0 || objectAge || objectSize,
    { message: 'A Storage Lens group needs at least one filter' },
  );

export type GroupFilter = z.infer<typeof groupFilterSchema>;
type Range = NonNullable<GroupFilter['objectAge']>;

function nonEmpty<Item>(items: readonly Item[]): Item[] | undefined {
  return items.length > 0 ? [...items] : undefined;
}

function toConditions(filter: GroupFilter): StorageLensGroupAndOperator {
  const { objectAge, objectSize } = filter;
  const conditions: StorageLensGroupAndOperator = {
    MatchAnyPrefix: nonEmpty(filter.prefixes),
    MatchAnySuffix: nonEmpty(filter.suffixes),
    MatchAnyTag: nonEmpty(filter.tags.map(({ key, value }) => ({ Key: key, Value: value }))),
    MatchObjectAge: objectAge
      ? { DaysGreaterThan: objectAge.min, DaysLessThan: objectAge.max }
      : undefined,
    MatchObjectSize: objectSize
      ? { BytesGreaterThan: objectSize.min, BytesLessThan: objectSize.max }
      : undefined,
  };
  return Object.fromEntries(
    Object.entries(conditions).filter(([, value]) => value !== undefined),
  ) as StorageLensGroupAndOperator;
}

/** AWS wants a single condition at the top and several inside And or Or. */
export function toSdkFilter(filter: GroupFilter): StorageLensGroupFilter {
  const conditions = toConditions(filter);
  if (Object.keys(conditions).length === 1) return conditions;
  return filter.operator === 'or' ? { Or: conditions } : { And: conditions };
}

function toRange(min: number | undefined, max: number | undefined): Range | null {
  if (min === undefined && max === undefined) return null;
  return { ...(min === undefined ? {} : { min }), ...(max === undefined ? {} : { max }) };
}

export function fromSdkFilter(filter: StorageLensGroupFilter | undefined): GroupFilter {
  const conditions: StorageLensGroupAndOperator = filter?.Or ?? filter?.And ?? filter ?? {};
  const { MatchObjectAge: age, MatchObjectSize: size } = conditions;
  return {
    operator: filter?.Or ? 'or' : 'and',
    prefixes: conditions.MatchAnyPrefix ?? [],
    suffixes: conditions.MatchAnySuffix ?? [],
    tags: (conditions.MatchAnyTag ?? []).map(({ Key, Value }) => ({
      key: Key ?? '',
      value: Value ?? '',
    })),
    objectAge: toRange(age?.DaysGreaterThan, age?.DaysLessThan),
    objectSize: toRange(size?.BytesGreaterThan, size?.BytesLessThan),
  };
}
