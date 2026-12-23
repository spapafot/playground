import { describe, expect, it } from 'vitest';
import { applyListEdit } from './list-edits.js';

describe('applyListEdit', () => {
  it('should keep what was added elsewhere and not bring back what was removed', () => {
    // Arrange
    const loaded = ['sg-1', 'sg-2', 'sg-3'];
    const current = ['sg-1', 'sg-2', 'sg-4'];
    const desired = ['sg-1', 'sg-3', 'sg-5'];

    // Act
    const result = applyListEdit(current, loaded, desired);

    // Assert
    expect(result).toEqual(['sg-1', 'sg-4', 'sg-5']);
  });

  it('should answer the desired list when nothing changed elsewhere', () => {
    expect(applyListEdit(['sg-1'], ['sg-1'], ['sg-2'])).toEqual(['sg-2']);
  });
});
