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
};

describe('batch-evaluation-form', () => {
  it('should accept a name, one evaluator and one service name', () => {
    expect(hasBatchEvaluationFormErrors(validateBatchEvaluationForm(FILLED))).toBe(false);
  });

  it('should refuse more than 10 evaluators and a log group with a space', () => {
    // Act
    const errors = validateBatchEvaluationForm({
      ...FILLED,
      evaluatorIds: Array.from({ length: 11 }, (_value, index) => `Builtin.E${index}`),
      logGroupNames: '/aws/ok\nbad name',
    });

    // Assert
    expect(errors.evaluatorIds).toBe('Choose 1 to 10 evaluators.');
    expect(errors.logGroupNames).toContain('Use letters, numbers');
  });

  it('should send one entry per non-empty line and leave out empty lists', () => {
    // Act
    const input = toStartBatchEvaluationInput({
      ...FILLED,
      serviceNames: ' a.DEFAULT \n\nb.DEFAULT',
      logGroupNamePrefixes: '/aws/',
    });

    // Assert
    expect(input).toEqual({
      name: 'lc_eval',
      evaluatorIds: ['Builtin.Helpfulness'],
      serviceNames: ['a.DEFAULT', 'b.DEFAULT'],
      logGroupNamePrefixes: ['/aws/'],
    });
  });
});
