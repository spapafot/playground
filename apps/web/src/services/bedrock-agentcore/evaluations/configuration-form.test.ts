import { describe, expect, it } from 'vitest';

import {
  configurationFormValues,
  EMPTY_FILTER,
  hasConfigurationErrors,
  validateConfigurationChanges,
} from './configuration-form';
import { builtInDescription, evaluatorCategory, formatEvaluatorName } from './evaluations-format';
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

describe('built-in evaluators', () => {
  it.each([
    ['Builtin.Correctness', 'TRACE', 'Correctness', 'Response quality evaluators'],
    ['Builtin.GoalSuccessRate', 'SESSION', 'Goal success rate', 'Task completion evaluators'],
    ['Builtin.Goal.Accuracy', 'SESSION', 'Goal accuracy', 'Task completion evaluators'],
    ['Builtin.ToolUse', 'TOOL_CALL', 'Tool use', 'Component level evaluators'],
    ['Builtin.Harmfulness', 'TRACE', 'Harmfulness', 'Safety evaluators'],
  ])('should show %s of the level %s as "%s" under "%s"', (id, level, name, category) => {
    expect(formatEvaluatorName(id)).toBe(name);
    expect(evaluatorCategory({ id, level })).toBe(category);
  });

  it('should leave the kind of metric out of a description', () => {
    const description = 'Response Quality Metric. Evaluates the answer';
    expect(builtInDescription({ description })).toBe('Evaluates the answer');
  });
});

describe('validateConfigurationChanges', () => {
  it('should ask for a session timeout of up to 60 minutes, but keep a longer stored one', () => {
    const stored = { ...firstOpened, sessionTimeout: '90' };
    const edited = { ...stored, description: 'Mine' };
    expect(validateConfigurationChanges(edited, stored).sessionTimeout).toBeUndefined();
    const longer = { ...stored, sessionTimeout: '61' };
    expect(validateConfigurationChanges(longer, stored).sessionTimeout).toBe(
      'Enter a whole number from 1 to 60.',
    );
  });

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
