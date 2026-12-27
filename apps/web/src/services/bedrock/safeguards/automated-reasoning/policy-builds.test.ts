import { describe, expect, it } from 'vitest';

import { buildWorkflow, definition } from '../safeguards-test-data';
import { isSameDefinition, policyBuildsOf, testRunBuildOf } from './policy-builds';

describe('policy builds', () => {
  it('should take the newest completed build that made a definition', () => {
    // Arrange
    const builds = [
      buildWorkflow({ id: 'cancelled', status: 'CANCELLED' }),
      buildWorkflow({ id: 'scenarios', type: 'GENERATE_POLICY_SCENARIOS' }),
      buildWorkflow({ id: 'latest', type: 'IMPORT_POLICY' }),
      buildWorkflow({ id: 'old' }),
    ];

    // Act
    const { running, latest } = policyBuildsOf(builds);

    // Assert
    expect(running).toEqual([]);
    expect(latest?.id).toBe('latest');
  });

  it('should run no test while a build makes a new definition', () => {
    // Arrange
    const builds = policyBuildsOf([
      buildWorkflow({ id: 'new', status: 'BUILDING' }),
      buildWorkflow({ id: 'old' }),
    ]);

    // Act
    const testRun = testRunBuildOf(builds);

    // Assert
    expect(testRun).toEqual({
      blockedReason: 'A build is running. Run the tests when it has ended.',
    });
  });

  it('should run no test while a build makes a definition behind one that makes scenarios', () => {
    // Arrange
    const builds = policyBuildsOf([
      buildWorkflow({ id: 'scenarios', type: 'GENERATE_POLICY_SCENARIOS', status: 'BUILDING' }),
      buildWorkflow({ id: 'new', status: 'BUILDING' }),
      buildWorkflow({ id: 'old' }),
    ]);

    // Act
    const testRun = testRunBuildOf(builds);

    // Assert
    expect(testRun.blockedReason).toBe('A build is running. Run the tests when it has ended.');
  });

  it('should run tests while a build only generates scenarios', () => {
    // Arrange
    const builds = policyBuildsOf([
      buildWorkflow({ type: 'GENERATE_POLICY_SCENARIOS', status: 'BUILDING' }),
      buildWorkflow({ id: 'latest' }),
    ]);

    // Act
    const testRun = testRunBuildOf(builds);

    // Assert
    expect(testRun).toEqual({ buildWorkflowId: 'latest' });
  });

  it('should run no test without a completed build', () => {
    // Act
    const testRun = testRunBuildOf(policyBuildsOf([buildWorkflow({ status: 'FAILED' })]));

    // Assert
    expect(testRun.blockedReason).toContain('the policy has none');
  });

  describe('isSameDefinition', () => {
    it('should take the expression that a build writes for a missing text as equal', () => {
      // Arrange
      const stored = definition({ version: null });
      const built = definition({
        rules: stored.rules.map((rule) => ({ ...rule, alternateExpression: rule.expression })),
      });

      // Act and assert
      expect(isSameDefinition(built, stored)).toBe(true);
    });

    it('should see another text of a rule and another variable', () => {
      // Arrange
      const stored = definition();
      const [rule] = stored.rules;
      const reworded = definition({
        rules: rule ? [{ ...rule, alternateExpression: 'Part-timers accrue nothing.' }] : [],
      });

      // Act and assert
      expect(isSameDefinition(reworded, stored)).toBe(false);
      expect(isSameDefinition(definition({ variables: [] }), stored)).toBe(false);
    });
  });
});
