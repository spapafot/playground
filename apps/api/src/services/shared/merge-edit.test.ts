import { describe, expect, it } from 'vitest';
import { mergeEdit } from './merge-edit.js';

interface Settings {
  description?: string;
  threshold?: number;
  from?: string;
  to?: string;
  actions?: string[];
}

describe('mergeEdit', () => {
  it('should change only what the user changed on top of the current settings', () => {
    // Arrange
    const loaded: Settings = { description: 'old', threshold: 1 };
    const current: Settings = { description: 'set elsewhere', threshold: 1 };

    // Act
    const merged = mergeEdit(current, { description: 'old', threshold: 2 }, loaded);

    // Assert
    expect(merged).toEqual({ description: 'set elsewhere', threshold: 2 });
  });

  it('should clear a field that the user emptied', () => {
    const loaded: Settings = { description: 'old', threshold: 1 };

    const merged = mergeEdit(loaded, { threshold: 1 }, loaded);

    expect(merged).toStrictEqual({ threshold: 1 });
  });

  it('should apply the added and removed entries of a list to the current one', () => {
    // Arrange
    const loaded: Settings = { actions: ['a', 'b'] };
    const current: Settings = { actions: ['a', 'b', 'elsewhere'] };

    // Act
    const merged = mergeEdit(current, { actions: ['b', 'mine'] }, loaded, { lists: ['actions'] });

    // Assert
    expect(merged).toEqual({ actions: ['b', 'elsewhere', 'mine'] });
  });

  it('should take the other fields of a group along with a change of one', () => {
    // Arrange
    const loaded: Settings = { from: '1', to: '2', threshold: 1 };
    const current: Settings = { from: '3', to: '4', threshold: 5 };

    // Act
    const merged = mergeEdit(current, { from: '1', to: '9', threshold: 1 }, loaded, {
      groups: [['from', 'to']],
    });

    // Assert
    expect(merged).toEqual({ from: '1', to: '9', threshold: 5 });
  });

  it('should replace the settings when the client does not say what it was built from', () => {
    const merged = mergeEdit<Settings>({ description: 'kept?', threshold: 1 }, { threshold: 2 }, undefined);

    expect(merged).toEqual({ threshold: 2 });
  });
});
