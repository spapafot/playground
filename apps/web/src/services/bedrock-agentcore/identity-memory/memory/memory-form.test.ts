import { describe, expect, it } from 'vitest';

import { createMemory, SEMANTIC_NAMESPACE } from '../identity-memory-test-data';
import {
  changeRowType,
  hasMemoryFormErrors,
  initialCreateValues,
  newStrategyRow,
  parseNamespaces,
  toCreateMemoryInput,
  toUpdateMemoryInput,
  validateMemoryForm,
  valuesFromMemory,
} from './memory-form';

describe('memory-form', () => {
  describe('newStrategyRow', () => {
    it('should number the default name when it is taken', () => {
      // Arrange
      const first = newStrategyRow('SEMANTIC', []);

      // Act
      const second = newStrategyRow('SEMANTIC', [first]);

      // Assert
      expect(first.name).toBe('SemanticMemory');
      expect(second.name).toBe('SemanticMemory2');
      expect(second.namespaces).toBe(SEMANTIC_NAMESPACE);
    });
  });

  describe('changeRowType', () => {
    it('should give an untouched row the new type defaults and keep edited values', () => {
      // Arrange
      const untouched = newStrategyRow('SEMANTIC', []);
      const edited = { ...newStrategyRow('SEMANTIC', []), name: 'Facts', namespaces: '/facts' };

      // Act
      const changed = changeRowType(untouched, 'SUMMARIZATION', [untouched]);
      const kept = changeRowType(edited, 'SUMMARIZATION', [edited]);

      // Assert
      expect(changed).toMatchObject({
        type: 'SUMMARIZATION',
        name: 'SummaryMemory',
        namespaces: `${SEMANTIC_NAMESPACE}/sessions/{sessionId}`,
      });
      expect(kept).toMatchObject({ type: 'SUMMARIZATION', name: 'Facts', namespaces: '/facts' });
    });

    it('should rename a numbered default name too', () => {
      // Arrange
      const first = newStrategyRow('SEMANTIC', []);
      const second = newStrategyRow('SEMANTIC', [first]);

      // Act
      const changed = changeRowType(second, 'SUMMARIZATION', [first, second]);

      // Assert
      expect(changed.name).toBe('SummaryMemory');
    });
  });

  describe('parseNamespaces', () => {
    it('should split on commas and drop empty entries', () => {
      expect(parseNamespaces(' /a/{actorId}, ,/b ')).toEqual(['/a/{actorId}', '/b']);
    });
  });

  describe('validateMemoryForm', () => {
    it('should flag a name with a hyphen, a namespace with a space and a missing role name', () => {
      // Arrange
      const values = {
        ...initialCreateValues(''),
        name: 'lc-memory',
        useExecutionRole: true,
        strategies: [{ ...newStrategyRow('SEMANTIC', []), namespaces: '/a b' }],
      };

      // Act
      const errors = validateMemoryForm(values);

      // Assert
      expect(errors.name).toContain('Start with a letter');
      expect(errors.serviceRole).toBe('Enter a role name.');
      expect(Object.values(errors.strategies)[0]?.namespaces).toContain('Letters, numbers');
      expect(hasMemoryFormErrors(errors)).toBe(true);
    });

    it('should accept the defaults with a name', () => {
      // Act
      const errors = validateMemoryForm({ ...initialCreateValues('role'), name: 'lc_memory' });

      // Assert
      expect(hasMemoryFormErrors(errors)).toBe(false);
    });
  });

  describe('toCreateMemoryInput', () => {
    it('should leave out an empty description and an unused role', () => {
      // Arrange
      const values = {
        ...initialCreateValues('role'),
        name: 'lc_memory',
        strategies: [{ ...newStrategyRow('USER_PREFERENCE', []), namespaces: '' }],
      };

      // Act
      const input = toCreateMemoryInput(values, undefined);

      // Assert
      expect(input).toEqual({
        name: 'lc_memory',
        eventExpiryDays: 90,
        strategies: [{ type: 'USER_PREFERENCE', name: 'UserPreferenceMemory' }],
      });
    });
  });

  describe('toUpdateMemoryInput', () => {
    it('should send nothing for an unchanged memory', () => {
      // Arrange
      const memory = createMemory();

      // Act
      const input = toUpdateMemoryInput(valuesFromMemory(memory), memory);

      // Assert
      expect(input).toEqual({});
    });

    it('should send only what changed', () => {
      // Arrange
      const memory = createMemory();
      const values = valuesFromMemory(memory);
      const [semantic] = values.strategies;
      const changed = {
        ...values,
        description: 'New',
        strategies: [{ ...semantic!, description: 'Facts' }],
      };

      // Act
      const input = toUpdateMemoryInput(changed, memory);

      // Assert
      expect(input).toEqual({
        description: 'New',
        modifyStrategies: [{ id: 'Semantic-bghfccas0a', description: 'Facts' }],
        deleteStrategyIds: ['UserPref-nm8w4odqoi'],
      });
    });

    it('should not delete a strategy that is already being deleted', () => {
      // Arrange
      const memory = createMemory();
      const deleting = {
        ...memory,
        strategies: memory.strategies.map((strategy) => ({ ...strategy, status: 'DELETING' })),
      };

      // Act
      const input = toUpdateMemoryInput(valuesFromMemory(deleting), deleting);

      // Assert
      expect(input.deleteStrategyIds).toBeUndefined();
    });
  });
});
