import { describe, expect, it } from 'vitest';

import { createEvaluator, createJudge, FUNCTION_ARN } from './evaluations-test-data';
import type { RatingScale } from './evaluations-types';
import {
  EMPTY_RATING_LEVEL,
  type EvaluatorFormValues,
  evaluatorFormValues,
  hasEvaluatorErrors,
  validateEvaluatorChanges,
} from './evaluator-form';

const firstOpened = evaluatorFormValues(createEvaluator());
/** What the service stores and the form would refuse. */
const ODD_SCALE: RatingScale = {
  type: 'NUMERICAL',
  levels: [
    { label: ' ', definition: 'Rude', value: 0 },
    { label: 'Good', definition: 'Polite', value: 1e-7 },
  ],
};
const withScale = (ratingScale: RatingScale) =>
  evaluatorFormValues(createEvaluator({ judge: createJudge({ ratingScale }) }));
const odd = withScale(ODD_SCALE);

describe('validateEvaluatorChanges', () => {
  it.each([
    ['odd levels', odd],
    ['a scale without levels', withScale({ type: 'CATEGORICAL', levels: [] })],
  ])('should save a description after %s were stored elsewhere', (_case, opened) => {
    const values = { ...opened, description: 'Mine' };
    const errors = validateEvaluatorChanges(values, firstOpened, opened);
    expect(hasEvaluatorErrors(errors)).toBe(false);
  });

  it('should check only the level that the user added to the stored ones', () => {
    const values = { ...odd, ratingLevels: [...odd.ratingLevels, EMPTY_RATING_LEVEL] };
    const { ratingLevels } = validateEvaluatorChanges(values, odd);
    expect(ratingLevels).toEqual([
      {},
      {},
      { label: 'Enter a label.', value: 'Enter a number from 0.' },
    ]);
  });

  it('should save another level with a stored instruction that is too long for the form', () => {
    const instructions = `{context} ${'x'.repeat(5000)}`;
    const stored = evaluatorFormValues(createEvaluator({ judge: createJudge({ instructions }) }));
    const errorsOf = (changes: Partial<EvaluatorFormValues>) =>
      validateEvaluatorChanges({ ...stored, ...changes }, stored);
    expect(stored.level).not.toBe('SESSION');
    expect(hasEvaluatorErrors(errorsOf({ level: 'SESSION' }))).toBe(false);
    // One that the user typed, and one without the placeholder of the new level, are still refused
    expect(errorsOf({ instructions: `${instructions}!` }).instructions).toMatch(/^Use up to/);
    const withoutContext = { ...stored, instructions: 'x'.repeat(5001) };
    expect(
      validateEvaluatorChanges({ ...withoutContext, level: 'SESSION' }, withoutContext)
        .instructions,
    ).toMatch(/placeholder/);
  });

  it('should ask for the values that the stored levels of another scale do not have', () => {
    const levels = [{ label: 'Good', definition: 'Polite' }];
    const stored = withScale({ type: 'CATEGORICAL', levels });
    const { ratingLevels } = validateEvaluatorChanges(
      { ...stored, scaleType: 'NUMERICAL' },
      stored,
    );
    expect(ratingLevels).toEqual([{ value: 'Enter a number from 0.' }]);
  });

  it('should ask for what the user emptied when the evaluator became code-based elsewhere', () => {
    const lambda = { functionArn: FUNCTION_ARN, timeoutSeconds: null };
    const opened = evaluatorFormValues(createEvaluator({ judge: null, lambda }));
    const values = { ...firstOpened, instructions: '' };
    const errors = validateEvaluatorChanges(values, firstOpened, opened);
    expect(errors.instructions).toBe('Enter the instruction.');
  });
});
