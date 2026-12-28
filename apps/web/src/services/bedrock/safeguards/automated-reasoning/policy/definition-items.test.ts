import { describe, expect, it } from 'vitest';

import type { PolicyDefinition } from '../../safeguards-types';
import { buildResults } from '../../safeguards-test-data';
import {
  deletionBlockedReason,
  itemIssues,
  nameError,
  newRuleId,
  rulesWithVariable,
  variableTypeLabel,
  withoutItem,
  withRule,
  withType,
} from './definition-items';

function rule(id: string, expression: string) {
  return { id, expression, alternateExpression: null };
}

const DEFINITION: PolicyDefinition = {
  version: '1',
  types: [{ name: 'Worker', description: null, values: [{ value: 'FULL', description: null }] }],
  variables: [
    { name: 'worker', type: 'Worker', description: 'Who' },
    { name: 'days', type: 'INT', description: 'Days' },
    { name: 'sick days', type: 'INT', description: 'Days' },
  ],
  rules: [
    rule('RULE00000001', '(=> (= worker FULL) (> days 2))'),
    rule('RULE00000002', '(> sick_days 2)'),
  ],
};

describe('definition items', () => {
  it('should make rule IDs that Bedrock takes', () => {
    // Act
    const ids = Array.from({ length: 50 }, newRuleId);

    // Assert
    for (const id of ids) expect(id).toMatch(/^[A-Z][A-Z0-9]{11}$/);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('should replace a rule in its place, and add an unknown one at the end', () => {
    // Act
    const replaced = withRule(DEFINITION, rule('RULE00000001', 'true'));
    const added = withRule(DEFINITION, rule('RULE00000003', 'true'));

    // Assert
    expect(replaced.rules.map(({ expression }) => expression)).toEqual(['true', '(> sick_days 2)']);
    expect(added.rules.map(({ id }) => id)).toEqual([
      'RULE00000001',
      'RULE00000002',
      'RULE00000003',
    ]);
  });

  it('should give the variables of a renamed type its new name', () => {
    // Arrange
    const renamed = { name: 'Person', description: null, values: [] };

    // Act
    const { types, variables } = withType(DEFINITION, renamed, 'Worker');

    // Assert
    expect(types).toEqual([renamed]);
    expect(variables.map(({ type }) => type)).toEqual(['Person', 'INT', 'INT']);
  });

  it('should find a variable in a rule only by its whole name', () => {
    expect(rulesWithVariable(DEFINITION, 'days')).toEqual(['RULE00000001']);
    expect(rulesWithVariable(DEFINITION, 'work')).toEqual([]);
    expect(rulesWithVariable(DEFINITION, 'sick_days')).toEqual(['RULE00000002']);
  });

  it('should name what keeps an item from being deleted', () => {
    // Arrange
    const ids = ['A', 'B', 'C', 'D', 'E'];
    const isUsedOften = { ...DEFINITION, rules: ids.map((id) => rule(id, '(> days 1)')) };

    // Assert
    expect(deletionBlockedReason(DEFINITION, 'type', 'Worker')).toBe(
      'Used by the variable worker.',
    );
    expect(deletionBlockedReason(DEFINITION, 'variable', 'sick days')).toBeUndefined();
    expect(deletionBlockedReason(DEFINITION, 'rule', 'RULE00000001')).toBeUndefined();
    expect(deletionBlockedReason(isUsedOften, 'variable', 'days')).toBe(
      'Used by the rules A, B, C and 2 more.',
    );
  });

  it('should leave out one item', () => {
    expect(withoutItem(DEFINITION, 'rule', 'RULE00000001').rules).toHaveLength(1);
    expect(withoutItem(DEFINITION, 'variable', 'days').variables).toHaveLength(2);
    expect(withoutItem(DEFINITION, 'type', 'Worker').types).toEqual([]);
  });

  it('should check a name against the pattern of Bedrock and the other names', () => {
    expect(nameError('sick days_2', [])).toBeUndefined();
    expect(nameError('', [])).toBe('Enter a name.');
    expect(nameError('2days', [])).toMatch(/^Start with a letter/);
    expect(nameError('sick-days', [])).toMatch(/^Start with a letter/);
    expect(nameError('a'.repeat(65), [])).toBe('Use up to 64 characters.');
    expect(nameError('days', ['days'])).toBe('days is already in use.');
  });

  it('should label the built-in types however they are stored', () => {
    expect(variableTypeLabel('bool', [])).toBe('Boolean');
    expect(variableTypeLabel('INT', [])).toBe('Integer');
    expect(variableTypeLabel('NUMBER', [])).toBe('Number');
    expect(variableTypeLabel('Worker', DEFINITION.types)).toBe('Worker');
  });

  it('should tell what the quality report says about an item', () => {
    // Arrange
    const { qualityReport } = buildResults();
    const unusedType = qualityReport && { ...qualityReport, unusedTypes: ['EmploymentType'] };

    // Assert
    expect(itemIssues(qualityReport, 'variable', 'bonusDays')).toEqual(['Unused variable']);
    expect(itemIssues(qualityReport, 'type', 'EmploymentType')).toEqual(['Unused: FULL_TIME']);
    expect(itemIssues(unusedType, 'type', 'EmploymentType')).toEqual(['Unused type']);
    expect(itemIssues(qualityReport, 'rule', 'A00000000001')).toEqual([]);
    expect(itemIssues(undefined, 'variable', 'bonusDays')).toEqual([]);
  });
});
