import { describe, expect, it } from 'vitest';

import { formatCriterion } from './access-analyzer-format';
import {
  toCriteria,
  toDrafts,
  validateAccessAnalyzerName,
  validateCriteria,
} from './archive-rule-model';

describe('archive-rule-model', () => {
  describe('validateCriteria', () => {
    it('should ask for a property and a value on an empty row', () => {
      // Act
      const errors = validateCriteria([{ key: '', operator: 'eq', values: ' ' }]);

      // Assert
      expect(errors).toEqual({ 0: { key: 'Choose a property.', values: 'Enter a value.' } });
    });

    it('should refuse a property used twice', () => {
      // Act
      const errors = validateCriteria([
        { key: 'resourceType', operator: 'eq', values: 'AWS::S3::Bucket' },
        { key: 'resourceType', operator: 'neq', values: 'AWS::IAM::Role' },
      ]);

      // Assert
      expect(errors).toEqual({ 1: { key: 'Use each property once.' } });
    });

    it('should accept a property with two operators that the stored rule has', () => {
      // Arrange
      const stored = [
        { key: 'resourceType', operator: 'eq' as const, values: ['AWS::S3::Bucket'] },
        { key: 'resourceType', operator: 'exists' as const, values: ['true'] },
      ];

      // Act
      const kept = validateCriteria(toDrafts(stored), stored);
      const added = validateCriteria(
        [...toDrafts(stored), { key: 'resourceType', operator: 'neq', values: 'AWS::IAM::Role' }],
        stored,
      );

      // Assert
      expect(kept).toEqual({});
      expect(added).toEqual({ 2: { key: 'Use each property once.' } });
    });

    it('should accept only true or false for public access and exists', () => {
      // Act
      const errors = validateCriteria([
        { key: 'isPublic', operator: 'eq', values: 'yes' },
        { key: 'error', operator: 'exists', values: 'false' },
      ]);

      // Assert
      expect(errors).toEqual({ 0: { values: 'Enter true or false.' } });
    });
  });

  it('should split comma separated values and keep one value for exists', () => {
    // Act
    const criteria = toCriteria([
      { key: 'principal.AWS', operator: 'eq', values: '111122223333, 444455556666,' },
      { key: 'error', operator: 'exists', values: 'false' },
    ]);

    // Assert
    expect(criteria).toEqual([
      { key: 'principal.AWS', operator: 'eq', values: ['111122223333', '444455556666'] },
      { key: 'error', operator: 'exists', values: ['false'] },
    ]);
    expect(toDrafts(criteria)[0]?.values).toBe('111122223333, 444455556666');
    expect(criteria.map(formatCriterion)).toEqual([
      'AWS account equals 111122223333 or 444455556666',
      'Error exists: false',
    ]);
  });

  it('should keep the values of a stored criterion that was not edited', () => {
    // Arrange
    const stored = [{ key: 'resource', operator: 'eq' as const, values: ['a,b', 'c'] }];
    const [draft] = toDrafts(stored);

    // Act
    const criteria = toCriteria([draft!, { ...draft!, operator: 'neq' }], stored);

    // Assert
    expect(criteria).toEqual([
      ...stored,
      { key: 'resource', operator: 'neq', values: ['a', 'b', 'c'] },
    ]);
  });

  it('should explain a name that does not start with a letter', () => {
    // Act
    const error = validateAccessAnalyzerName('1-analyzer', 'analyzer name');

    // Assert
    expect(error).toBe(
      'Start the analyzer name with a letter and use only letters, numbers, periods, hyphens and underscores.',
    );
  });
});
