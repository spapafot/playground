import { describe, expect, it } from 'vitest';

import {
  filtersOf,
  validateDraft,
  validatePrefixFilter,
  validateScanFilter,
  type FilterRules,
} from './filter-list';

const rules: FilterRules = { maxFilters: 2, validateFilter: validateScanFilter };

describe('filter list', () => {
  it('should include a filter that was typed but not added', () => {
    expect(filtersOf({ added: ['a'], draft: ' b ' })).toEqual(['a', 'b']);
  });

  it.each([
    [{ added: ['a'], draft: 'a' }, 'This filter is already in the list.'],
    [{ added: ['a', 'b'], draft: 'c' }, 'You can add up to 2 filters.'],
    [{ added: [], draft: 'x'.repeat(257) }, 'A filter can be at most 256 characters.'],
    [{ added: ['a', 'b'], draft: '' }, null],
    [{ added: [], draft: 'prod/*' }, null],
  ])('should check the draft of %j', (list, expected) => {
    expect(validateDraft(list, rules)).toBe(expected);
  });

  it.each(['prod', '*', 'prod/*', '*-web', 'a.b_c/d*'])(
    'should accept the scan filter %s',
    (filter) => {
      expect(validateScanFilter(filter)).toBeNull();
    },
  );

  it.each(['Prod', 'a b', '/web', 'web/'])('should refuse the scan filter %s', (filter) => {
    expect(validateScanFilter(filter)).not.toBeNull();
  });

  it.each(['prod', 'prod-', 'prod/', 'team/web.'])(
    'should accept the start of a repository name %s',
    (filter) => {
      expect(validatePrefixFilter(filter)).toBeNull();
    },
  );

  it.each(['prod*', 'Prod', '/web'])('should refuse the prefix %s', (filter) => {
    expect(validatePrefixFilter(filter)).not.toBeNull();
  });
});
