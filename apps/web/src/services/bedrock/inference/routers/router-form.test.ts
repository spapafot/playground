import { describe, expect, it } from 'vitest';

import {
  HAIKU_PROFILE,
  MODEL_OPTIONS,
  NOVA_PRO_PROFILE,
  SONNET_PROFILE,
} from '../inference-test-data';
import {
  INITIAL_ROUTER_VALUES,
  secondModelCandidates,
  validateRouterName,
  withFirstModel,
} from './router-form';

describe('router form', () => {
  it('should offer the other models of the same family as model 2', () => {
    // Act
    const candidates = secondModelCandidates(MODEL_OPTIONS, HAIKU_PROFILE.arn);

    // Assert
    expect(candidates.map((profile) => profile.arn)).toEqual([SONNET_PROFILE.arn]);
  });

  it('should drop model 2 and the fallback when model 1 changes family', () => {
    // Arrange
    const values = {
      ...INITIAL_ROUTER_VALUES,
      firstModelArn: HAIKU_PROFILE.arn,
      secondModelArn: SONNET_PROFILE.arn,
      fallbackModelArn: SONNET_PROFILE.arn,
    };

    // Act
    const changed = withFirstModel(values, NOVA_PRO_PROFILE.arn, MODEL_OPTIONS);

    // Assert
    expect(changed).toMatchObject({
      firstModelArn: NOVA_PRO_PROFILE.arn,
      secondModelArn: null,
      fallbackModelArn: null,
    });
  });

  it.each([
    ['lc router', null],
    ['lc__router', 'separators'],
    ['', 'empty'],
    ['r'.repeat(65), 'too long'],
  ])('should check the name %s (%s)', (name, problem) => {
    expect(validateRouterName(name) === null).toBe(problem === null);
  });
});
