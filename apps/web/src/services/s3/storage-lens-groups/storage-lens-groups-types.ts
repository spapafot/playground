import type { TagMap } from '../s3-types';

export type GroupOperator = 'and' | 'or';

/** A range in days or bytes. At least one end is set. */
export interface FilterRange {
  min?: number;
  max?: number;
}

export interface GroupFilter {
  operator: GroupOperator;
  prefixes: string[];
  suffixes: string[];
  tags: { key: string; value: string }[];
  objectAge: FilterRange | null;
  objectSize: FilterRange | null;
}

export interface StorageLensGroup {
  name: string;
  arn: string;
  filter: GroupFilter;
  tags: TagMap;
}

export interface GroupFilterChange {
  filter: GroupFilter;
  /** The filter that the page was opened with. */
  loaded: GroupFilter;
}
