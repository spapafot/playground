import { describe, expect, it } from 'vitest';

import {
  EMPTY_BATCH_EVALUATION_FORM,
  hasBatchEvaluationFormErrors,
  toStartBatchEvaluationInput,
  validateBatchEvaluationForm,
} from './batch-evaluation-form';

const FILLED = {
  ...EMPTY_BATCH_EVALUATION_FORM,
  name: 'lc_eval',
  evaluatorIds: ['Builtin.Helpfulness'],
  serviceNames: 'lc_agent.DEFAULT',
  logGroups: '/aws/lc',
};

describe('batch-evaluation-form', () => {
  it('should accept a name, one evaluator, one service name and one log group', () => {
    expect(hasBatchEvaluationFormErrors(validateBatchEvaluationForm(FILLED))).toBe(false);
  });

  it('should refuse more than 10 evaluators and a log group with a space', () => {
    // Act
    const errors = validateBatchEvaluationForm({
      ...FILLED,
      evaluatorIds: Array.from({ length: 11 }, (_value, index) => `Builtin.E${index}`),
      logGroups: '/aws/ok\nbad name',
    });

    // Assert
    expect(errors.evaluatorIds).toBe('Choose 1 to 10 evaluators.');
    expect(errors.logGroups).toContain('Use letters, numbers');
  });

  it.each(['NAMES', 'PREFIXES'] as const)('should ask for a log group by %s', (logGroupChoice) => {
    const errors = validateBatchEvaluationForm({ ...FILLED, logGroupChoice, logGroups: '\n' });
    expect(errors.logGroups).toBe('Enter at least one.');
  });

  it('should send one entry per non-empty line and only the chosen kind of log groups', () => {
    // Act
    const input = toStartBatchEvaluationInput({
      ...FILLED,
      serviceNames: ' a.DEFAULT \n\nb.DEFAULT',
      logGroupChoice: 'PREFIXES',
      logGroups: '/aws/',
    });

    // Assert
    expect(input).toEqual({
      name: 'lc_eval',
      evaluatorIds: ['Builtin.Helpfulness'],
      serviceNames: ['a.DEFAULT', 'b.DEFAULT'],
      logGroupNames: [],
      logGroupNamePrefixes: ['/aws/'],
    });
  });
});
