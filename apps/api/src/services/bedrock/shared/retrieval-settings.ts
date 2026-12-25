import type {
  KnowledgeBaseVectorSearchConfiguration,
  ManagedSearchConfiguration,
  RetrievalFilter,
} from '@aws-sdk/client-bedrock-agent-runtime';
import { z } from 'zod';

const MAX_RESULTS = 100;
const MAX_FILTER_TEXT_LENGTH = 1000;

export const SEARCH_TYPES = ['HYBRID', 'SEMANTIC'] as const;

/** The filter operators that take one metadata key and one value. */
export const FILTER_OPERATORS = [
  'equals',
  'notEquals',
  'greaterThan',
  'greaterThanOrEquals',
  'lessThan',
  'lessThanOrEquals',
  'in',
  'notIn',
  'startsWith',
  'listContains',
  'stringContains',
] as const;

const filterScalarSchema = z.union([
  z.string().min(1).max(MAX_FILTER_TEXT_LENGTH),
  z.number(),
  z.boolean(),
]);
const filterValueSchema = z.union([filterScalarSchema, z.array(filterScalarSchema).min(1)]);

/** How a knowledge base is searched. What is left out takes the default of Bedrock. */
export const retrievalSettingsSchema = z.object({
  numberOfResults: z.number().int().min(1).max(MAX_RESULTS).optional(),
  searchType: z.enum(SEARCH_TYPES).optional(),
  filter: z
    .object({
      key: z.string().min(1).max(MAX_FILTER_TEXT_LENGTH),
      operator: z.enum(FILTER_OPERATORS),
      value: filterValueSchema,
    })
    .optional(),
});

export type RetrievalSettings = z.infer<typeof retrievalSettingsSchema>;

/** TypeScript cannot see that a computed key is one member of the SDK's union, hence the cast. */
function toRetrievalFilter({
  key,
  operator,
  value,
}: NonNullable<RetrievalSettings['filter']>): RetrievalFilter {
  return { [operator]: { key, value } } as unknown as RetrievalFilter;
}

export function toVectorSearchConfiguration({
  numberOfResults,
  searchType,
  filter,
}: RetrievalSettings): KnowledgeBaseVectorSearchConfiguration {
  return {
    numberOfResults,
    overrideSearchType: searchType,
    filter: filter ? toRetrievalFilter(filter) : undefined,
  };
}

/** A managed knowledge base always searches by meaning and by text, so it takes no search type. */
export function toManagedSearchConfiguration({
  numberOfResults,
  filter,
}: RetrievalSettings): ManagedSearchConfiguration {
  return { numberOfResults, filter: filter ? toRetrievalFilter(filter) : undefined };
}
