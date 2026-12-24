import { describe, expect, it, vi } from 'vitest';
import { withReportedRollback } from './reported-rollback.js';

const LEFTOVER_TEXT = 'Some changes stayed.';

describe('withReportedRollback', () => {
  it('should answer the result and undo nothing when every step works', async () => {
    // Arrange
    const undo = vi.fn();

    // Act
    const result = await withReportedRollback(LEFTOVER_TEXT, (onFailure) => {
      onFailure(undo);
      return Promise.resolve('saved');
    });

    // Assert
    expect(result).toBe('saved');
    expect(undo).not.toHaveBeenCalled();
  });

  it('should keep the first error as it is when every undo step works', async () => {
    // Act
    const change = withReportedRollback(LEFTOVER_TEXT, (onFailure) => {
      onFailure(() => Promise.resolve());
      return Promise.reject(new Error('refused'));
    });

    // Assert
    await expect(change).rejects.toThrow(/^refused$/);
  });

  it('should try every undo step and say that something stayed when one of them fails', async () => {
    // Arrange
    const undone: string[] = [];

    // Act
    const change = withReportedRollback(LEFTOVER_TEXT, (onFailure) => {
      onFailure(() => Promise.resolve(undone.push('first')));
      onFailure(() => Promise.reject(new Error('undo refused')));
      return Promise.reject(new Error('refused.'));
    });

    // Assert
    await expect(change).rejects.toThrow(/^refused\. Some changes stayed\.$/);
    expect(undone).toEqual(['first']);
  });

  it('should name what stayed for the undo steps that failed only', async () => {
    // Act
    const change = withReportedRollback(LEFTOVER_TEXT, (onFailure) => {
      onFailure(() => Promise.reject(new Error('undo refused')), 'A stayed.');
      onFailure(() => Promise.resolve(), 'B stayed.');
      return Promise.reject(new Error('refused'));
    });

    // Assert
    await expect(change).rejects.toThrow(/^refused\. A stayed\. Some changes stayed\.$/);
  });
});
