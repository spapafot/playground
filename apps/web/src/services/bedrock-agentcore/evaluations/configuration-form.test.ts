import { describe, expect, it } from 'vitest';

import {
  configurationFormValues,
  EMPTY_FILTER,
  hasConfigurationErrors,
  validateConfigurationChanges,
} from './configuration-form';
import { createConfiguration } from './evaluations-test-data';

const firstOpened = configurationFormValues(createConfiguration());
/** What the service stores and the form would refuse. */
const ODD = createConfiguration({
  filters: [
    { key: 'user', operator: 'Equals', value: '' },
    { key: 'cost', operator: 'GreaterThan', value: 1e-7 },
  ],
  evaluatorIds: Array.from({ length: 11 }, (_, index) => `Builtin.Evaluator${index}`),
  logGroupNames: [],
});
const odd = configurationFormValues(ODD);

describe('validateConfigurationChanges', () => {
  it('should save a description after odd values were stored elsewhere', () => {
    const values = { ...odd, description: 'Mine' };
    const errors = validateConfigurationChanges(values, firstOpened, odd);
    expect(hasConfigurationErrors(errors)).toBe(false);
  });

  it('should check only the filter that the user added to the stored ones', () => {
    const values = { ...odd, filters: [...odd.filters, EMPTY_FILTER] };
    const { filters } = validateConfigurationChanges(values, odd);
    expect(filters).toEqual([{}, {}, { key: 'Enter a key.', value: 'Enter a value.' }]);
  });

  it('should refuse to remove a description that was added elsewhere', () => {
    const opened = { ...firstOpened, description: 'Theirs' };
    const first = { ...firstOpened, description: '' };
    const { description } = validateConfigurationChanges(first, first, opened);
    expect(description).toMatch(/^The service cannot remove a description/);
  });
});
