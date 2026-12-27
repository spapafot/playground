import { describe, expect, it } from 'vitest';

import { replacedValues } from '../../../../utils/edited-form';
import { createMemory, SEMANTIC_NAMESPACE } from '../identity-memory-test-data';
import {
  changeRowType,
  describeMemory,
  hasMemoryFormErrors,
  initialCreateValues,
  NAMESPACE_CONSTRAINT,
  newStrategyRow,
  reapplyMemoryEdits,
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
      expect(second.namespace).toBe(SEMANTIC_NAMESPACE);
    });
  });

  describe('changeRowType', () => {
    it('should give an untouched row the new type defaults and keep edited values', () => {
      // Arrange
      const untouched = newStrategyRow('SEMANTIC', []);
      const edited = { ...newStrategyRow('SEMANTIC', []), name: 'Facts', namespace: '/facts' };

      // Act
      const changed = changeRowType(untouched, 'SUMMARIZATION', [untouched]);
      const kept = changeRowType(edited, 'SUMMARIZATION', [edited]);

      // Assert
      expect(changed).toMatchObject({
        type: 'SUMMARIZATION',
        name: 'SummaryMemory',
        namespace: `${SEMANTIC_NAMESPACE}/sessions/{sessionId}`,
      });
      expect(kept).toMatchObject({ type: 'SUMMARIZATION', name: 'Facts', namespace: '/facts' });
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

  describe('validateMemoryForm', () => {
    it('should flag a name with a hyphen, a namespace with a space and a missing role name', () => {
      // Arrange
      const values = {
        ...initialCreateValues(''),
        name: 'lc-memory',
        useExecutionRole: true,
        strategies: [{ ...newStrategyRow('SEMANTIC', []), namespace: '/a b, /c' }],
      };

      // Act
      const errors = validateMemoryForm(values);

      // Assert
      expect(errors.name).toContain('Start with a letter');
      expect(errors.serviceRole).toBe('Enter a role name.');
      expect(Object.values(errors.strategies)[0]?.namespace).toContain('Letters, numbers');
      expect(hasMemoryFormErrors(errors)).toBe(true);
    });

    it('should accept the defaults with a name', () => {
      // Act
      const errors = validateMemoryForm({ ...initialCreateValues('role'), name: 'lc_memory' });

      // Assert
      expect(hasMemoryFormErrors(errors)).toBe(false);
    });
  });

  describe('validateMemoryForm of a stored memory', () => {
    it('should accept every stored value that was not touched', () => {
      // Arrange
      const memory = createMemory({
        eventExpiryDays: 1,
        strategies: [{ ...createMemory().strategies[0]!, namespaces: ['/a b'] }],
      });

      // Act
      const errors = validateMemoryForm(valuesFromMemory(memory), memory);

      // Assert
      expect(hasMemoryFormErrors(errors)).toBe(false);
    });

    it('should refuse a variable that the service does not fill in', () => {
      // Arrange
      const values = initialCreateValues('role');
      const row = newStrategyRow('SEMANTIC', []);
      const errorFor = (namespace: string) =>
        validateMemoryForm({ ...values, strategies: [{ ...row, namespace }] }).strategies[row.key]
          ?.namespace;

      // Act and assert
      expect(errorFor('/x/{unknown}')).toBe(NAMESPACE_CONSTRAINT);
      expect(errorFor('/{memoryStrategyId}/{actorId}/{sessionId}')).toBeUndefined();
    });

    it('should refuse to clear a namespace, which the service would keep', () => {
      // Arrange
      const memory = createMemory();
      const values = valuesFromMemory(memory);
      const strategies = values.strategies.map((row) => ({ ...row, namespace: '' }));

      // Act
      const errors = validateMemoryForm({ ...values, strategies }, memory);

      // Assert
      expect(errors.strategies['Semantic-bghfccas0a']?.namespace).toBe(
        'A namespace can be changed but not removed.',
      );
    });
  });

  describe('reapplyMemoryEdits', () => {
    it('should put the changes of the user on top of the strategies as they are now', () => {
      // Arrange
      const opened = createMemory();
      const [semantic, preference] = opened.strategies;
      const added = newStrategyRow('SUMMARIZATION', []);
      const values = valuesFromMemory(opened);
      const edited = {
        ...values,
        description: 'Mine',
        strategies: [{ ...values.strategies[0]!, description: 'Facts' }, added],
      };
      const elsewhere = { ...semantic!, id: 'Other-aaaaaaaaaa', name: 'Other' };
      const stored = createMemory({
        eventExpiryDays: 90,
        strategies: [{ ...semantic!, namespaces: ['/moved'] }, preference!, elsewhere],
      });

      // Act
      const reapplied = reapplyMemoryEdits(values, edited, valuesFromMemory(stored));

      // Assert
      expect(reapplied).toMatchObject({ description: 'Mine', eventExpiryDays: '90' });
      expect(reapplied.strategies).toMatchObject([
        { existingId: semantic!.id, description: 'Facts', namespace: '/moved' },
        { existingId: 'Other-aaaaaaaaaa' },
        { existingId: null, name: 'SummaryMemory' },
      ]);
    });

    it('should name what was changed elsewhere and the user changed too', () => {
      // Arrange
      const opened = createMemory();
      const [semantic, preference] = opened.strategies;
      const values = valuesFromMemory(opened);
      const edited = {
        ...values,
        strategies: values.strategies.map((row) => ({ ...row, namespace: '/mine' })),
      };
      const stored = createMemory({ strategies: [{ ...semantic!, namespaces: ['/theirs'] }] });

      // Act
      const storedValues = valuesFromMemory(stored);
      const reapplied = reapplyMemoryEdits(values, edited, storedValues);

      // Assert
      expect(
        replacedValues(
          describeMemory(values),
          describeMemory(storedValues),
          describeMemory(reapplied),
        ),
      ).toEqual([
        { label: `Namespace of strategy ${semantic!.name}`, text: '/theirs' },
        { label: `Strategy ${preference!.name}`, text: '' },
        { label: `Namespace of strategy ${preference!.name}`, text: '' },
        { label: `Description of strategy ${preference!.name}`, text: '' },
      ]);
      expect(toUpdateMemoryInput(reapplied, stored)).toMatchObject({
        modifyStrategies: [
          {
            id: semantic!.id,
            namespaces: ['/mine'],
            loaded: { description: semantic!.description, namespaces: ['/theirs'] },
          },
        ],
        addStrategies: [{ name: preference!.name, namespaces: ['/mine'] }],
      });
    });
  });

  describe('toCreateMemoryInput', () => {
    it('should leave out an empty description and an unused role', () => {
      // Arrange
      const values = {
        ...initialCreateValues('role'),
        name: 'lc_memory',
        strategies: [{ ...newStrategyRow('USER_PREFERENCE', []), namespace: '' }],
      };

      // Act
      const input = toCreateMemoryInput(values);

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
        modifyStrategies: [
          {
            id: 'Semantic-bghfccas0a',
            description: 'Facts',
            loaded: {
              description: memory.strategies[0]?.description,
              namespaces: memory.strategies[0]?.namespaces,
            },
          },
        ],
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
