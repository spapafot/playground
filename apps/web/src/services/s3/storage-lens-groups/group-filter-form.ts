import { STORAGE_LENS_GROUP_NAME_PATTERN } from '../storage-lens/storage-lens-form';
import { wholeNumberError } from '../shared/whole-number';
import type { FilterRange, GroupFilter, GroupOperator } from './storage-lens-groups-types';

export type FilterKind = 'prefixes' | 'suffixes' | 'tags' | 'age' | 'size';

export const FILTER_KIND_LABELS: Record<FilterKind, string> = {
  prefixes: 'Prefixes',
  suffixes: 'Suffixes',
  tags: 'Object tags',
  age: 'Age',
  size: 'Size',
};
const FILTER_KINDS = Object.keys(FILTER_KIND_LABELS) as FilterKind[];

export const OPERATOR_LABELS: Record<GroupOperator, string> = {
  and: 'AND - objects match all filters',
  or: 'OR - objects match any filter',
};

/** The filter as typed: ranges stay text until the form is sent. */
export interface GroupFilterFormValues {
  kinds: FilterKind[];
  operator: GroupOperator;
  prefixes: string[];
  suffixes: string[];
  tags: { key: string; value: string }[];
  minAge: string;
  maxAge: string;
  minSize: string;
  maxSize: string;
}

/** One message per row of a list, undefined for a valid row. */
export type RowErrors = Array<string | undefined>;

/** The list fields carry one error per row; a field without errors is left undefined. */
export interface GroupFilterFormErrors {
  kinds?: string;
  prefixes?: RowErrors;
  suffixes?: RowErrors;
  tags?: RowErrors;
  age?: string;
  size?: string;
}

export const EMPTY_GROUP_FILTER_FORM: GroupFilterFormValues = {
  kinds: [],
  operator: 'and',
  prefixes: [''],
  suffixes: [''],
  tags: [{ key: '', value: '' }],
  minAge: '',
  maxAge: '',
  minSize: '',
  maxSize: '',
};

export function groupNameError(name: string): string | undefined {
  return STORAGE_LENS_GROUP_NAME_PATTERN.test(name)
    ? undefined
    : 'Enter up to 64 letters, digits, hyphens and underscores.';
}

function rangeText(value: number | undefined): string {
  return value === undefined ? '' : String(value);
}

export function toGroupFilterForm(filter: GroupFilter): GroupFilterFormValues {
  const { prefixes, suffixes, tags, objectAge, objectSize } = filter;
  const isUsed: Record<FilterKind, boolean> = {
    prefixes: prefixes.length > 0,
    suffixes: suffixes.length > 0,
    tags: tags.length > 0,
    age: objectAge !== null,
    size: objectSize !== null,
  };
  return {
    kinds: FILTER_KINDS.filter((kind) => isUsed[kind]),
    operator: filter.operator,
    prefixes: prefixes.length > 0 ? prefixes : [''],
    suffixes: suffixes.length > 0 ? suffixes : [''],
    tags: tags.length > 0 ? tags : [{ key: '', value: '' }],
    minAge: rangeText(objectAge?.min),
    maxAge: rangeText(objectAge?.max),
    minSize: rangeText(objectSize?.min),
    maxSize: rangeText(objectSize?.max),
  };
}

function rangeError(minText: string, maxText: string, unit: string): string | undefined {
  if (!minText.trim() && !maxText.trim()) return `Enter a minimum, a maximum or both.`;
  const error =
    (minText.trim() ? wholeNumberError(minText, { min: 0 }) : undefined) ??
    (maxText.trim() ? wholeNumberError(maxText, { min: 1 }) : undefined);
  if (error) return error;
  return minText.trim() && maxText.trim() && Number(minText) >= Number(maxText)
    ? `The minimum ${unit} must be below the maximum.`
    : undefined;
}

/** An empty or repeated row is refused: S3 would keep the repeat and show it twice. */
function rowErrors(
  values: string[],
  emptyError: string,
  repeatError: string,
): RowErrors | undefined {
  const errors = values.map((value, index) => {
    if (!value) return emptyError;
    return values.indexOf(value) < index ? repeatError : undefined;
  });
  return errors.some(Boolean) ? errors : undefined;
}

export function validateGroupFilterForm(form: GroupFilterFormValues): GroupFilterFormErrors {
  const has = (kind: FilterKind) => form.kinds.includes(kind);
  return {
    kinds: form.kinds.length > 0 ? undefined : 'Choose at least one filter.',
    prefixes: has('prefixes')
      ? rowErrors(form.prefixes, 'Enter a prefix.', 'This prefix is already in the list.')
      : undefined,
    suffixes: has('suffixes')
      ? rowErrors(form.suffixes, 'Enter a suffix.', 'This suffix is already in the list.')
      : undefined,
    tags: has('tags')
      ? rowErrors(
          form.tags.map(({ key }) => key),
          'Enter a tag key.',
          'Tag keys must be unique.',
        )
      : undefined,
    age: has('age') ? rangeError(form.minAge, form.maxAge, 'age') : undefined,
    size: has('size') ? rangeError(form.minSize, form.maxSize, 'size') : undefined,
  };
}

function toRange(minText: string, maxText: string): FilterRange {
  return {
    ...(minText.trim() ? { min: Number(minText) } : {}),
    ...(maxText.trim() ? { max: Number(maxText) } : {}),
  };
}

/** The filter of a valid form. Filters that aren't chosen are left out. */
export function toGroupFilter(form: GroupFilterFormValues): GroupFilter {
  const has = (kind: FilterKind) => form.kinds.includes(kind);
  return {
    operator: form.operator,
    prefixes: has('prefixes') ? form.prefixes : [],
    suffixes: has('suffixes') ? form.suffixes : [],
    tags: has('tags') ? form.tags : [],
    objectAge: has('age') ? toRange(form.minAge, form.maxAge) : null,
    objectSize: has('size') ? toRange(form.minSize, form.maxSize) : null,
  };
}

export function toggleKind(
  kinds: readonly FilterKind[],
  kind: FilterKind,
  isChosen: boolean,
): FilterKind[] {
  return FILTER_KINDS.filter((item) => (item === kind ? isChosen : kinds.includes(item)));
}
