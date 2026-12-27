import { describe, expect, it } from 'vitest';

import { editsOf, errorsOfEdits, storedStates } from './stored-values';

const FIRST = { name: 'shop', note: '', from: 'a', to: 'b' };

describe('stored values of an edit form', () => {
  it('should not take a value that was changed elsewhere for a change of the user', () => {
    const opened = { ...FIRST, name: 'odd name' };
    const hasEdited = editsOf({ ...opened, note: 'mine' }, storedStates(FIRST, opened));
    expect(hasEdited('name')).toBe(false);
    expect(hasEdited('note')).toBe(true);
  });

  it('should not take a value of the first opening for one, which a unit puts back', () => {
    const opened = { ...FIRST, from: 'c', to: 'd' };
    const values = { ...opened, from: 'a', to: 'mine' };
    const errors = errorsOfEdits({ from: 'odd', to: 'wrong' }, values, storedStates(FIRST, opened));
    expect(errors).toEqual({ to: 'wrong' });
  });

  it('should take a field for one that was filled elsewhere and emptied by the user', () => {
    const opened = { ...FIRST, note: 'theirs' };
    expect(editsOf({ ...opened, note: '' }, storedStates(FIRST, opened))('note')).toBe(true);
  });

  it('should count fields as one setting when they are given together', () => {
    const errors = errorsOfEdits(
      { from: 'odd' },
      { ...FIRST, to: 'mine' },
      storedStates(FIRST, FIRST),
      { from: ['from', 'to'] },
    );
    expect(errors).toEqual({ from: 'odd' });
  });
});
