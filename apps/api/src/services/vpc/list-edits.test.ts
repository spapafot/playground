import { describe, expect, it } from 'vitest';
import { editedList, pendingEdit } from './list-edits.js';

describe('pendingEdit', () => {
  it('should leave out what is already so', () => {
    expect(pendingEdit(['a', 'b'], { add: ['b', 'c'], remove: ['a', 'd'] })).toEqual({
      add: ['c'],
      remove: ['a'],
    });
  });

  it('should answer no empty lists', () => {
    expect(pendingEdit(['a'], { add: ['a'], remove: [] })).toEqual({});
    expect(pendingEdit(['a'], undefined)).toEqual({});
  });
});

describe('editedList', () => {
  it('should keep an entry that the edit does not name', () => {
    expect(editedList(['a', 'elsewhere'], { add: ['b'], remove: ['a'] })).toEqual([
      'elsewhere',
      'b',
    ]);
  });
});
