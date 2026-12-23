import { z } from 'zod';

const MAX_EXCLUSION_FILTERS = 5;
const MAX_EXCLUSION_FILTER_LENGTH = 128;
const MAX_FILTER_WILDCARDS = 2;
const EXCLUSION_FILTER_PATTERN = /^[A-Za-z0-9._*-]+$/;
export const MAX_REPOSITORY_POLICY_LENGTH = 10240;
export const MAX_KMS_KEY_LENGTH = 2048;

const exclusionFilter = z
  .string()
  .min(1)
  .max(MAX_EXCLUSION_FILTER_LENGTH)
  .regex(EXCLUSION_FILTER_PATTERN, 'Filters use letters, numbers and ._*-')
  .refine((filter) => (filter.match(/\*/g) ?? []).length <= MAX_FILTER_WILDCARDS, {
    message: `A filter has at most ${MAX_FILTER_WILDCARDS} wildcards`,
  });

/** The tag settings of a repository, or of the repositories a creation template makes. */
export const tagMutabilityFields = {
  tagMutability: z.enum(['MUTABLE', 'IMMUTABLE']),
  exclusionFilters: z.array(exclusionFilter).max(MAX_EXCLUSION_FILTERS).default([]),
};
