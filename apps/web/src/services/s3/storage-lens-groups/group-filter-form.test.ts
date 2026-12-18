import { describe, expect, it } from 'vitest';

import {
  EMPTY_GROUP_FILTER_FORM,
  toGroupFilter,
  toGroupFilterForm,
  validateGroupFilterForm,
} from './group-filter-form';
import type { GroupFilter } from './storage-lens-groups-types';

const FILTER: GroupFilter = {
  operator: 'or',
  prefixes: ['logs/'],
  suffixes: [],
  tags: [{ key: 'kind', value: 'log' }],
  objectAge: { min: 30 },
  objectSize: { max: 1024 },
};

describe('group filter form', () => {
  it('should bring a stored filter back unchanged', () => {
    expect(toGroupFilter(toGroupFilterForm(FILTER))).toEqual(FILTER);
  });

  it('should ask for a filter', () => {
    expect(validateGroupFilterForm(EMPTY_GROUP_FILTER_FORM).kinds).toBe(
      'Choose at least one filter.',
    );
  });

  it('should mark only the empty and the repeated rows of a list', () => {
    const form = {
      ...EMPTY_GROUP_FILTER_FORM,
      kinds: ['prefixes' as const, 'tags' as const],
      prefixes: ['a/', '', 'a/'],
      tags: [
        { key: 'team', value: 'a' },
        { key: 'team', value: 'b' },
      ],
    };

    const errors = validateGroupFilterForm(form);

    expect(errors.prefixes).toEqual([
      undefined,
      'Enter a prefix.',
      'This prefix is already in the list.',
    ]);
    expect(errors.tags).toEqual([undefined, 'Tag keys must be unique.']);
    expect(errors.suffixes).toBeUndefined();
  });

  it('should want a minimum below the maximum', () => {
    const form = { ...EMPTY_GROUP_FILTER_FORM, kinds: ['age' as const], minAge: '9', maxAge: '9' };

    expect(validateGroupFilterForm(form).age).toBe('The minimum age must be below the maximum.');
  });

  it('should want one end of a range', () => {
    const form = { ...EMPTY_GROUP_FILTER_FORM, kinds: ['size' as const] };

    expect(validateGroupFilterForm(form).size).toBe('Enter a minimum, a maximum or both.');
  });

  it('should leave out the filters that are not chosen', () => {
    const form = { ...toGroupFilterForm(FILTER), kinds: ['prefixes' as const] };

    expect(toGroupFilter(form)).toEqual({
      ...FILTER,
      tags: [],
      objectAge: null,
      objectSize: null,
    });
  });
});
