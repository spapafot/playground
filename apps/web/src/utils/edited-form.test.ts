import { describe, expect, it } from 'vitest';

import { errorsOfChanges, reapplyEntries, reapplyFields } from './edited-form';

describe('reapplyFields', () => {
  it('should keep what the user changed and take over the rest', () => {
    const opened = { name: 'a', size: 1, color: 'red' };

    const values = reapplyFields(
      opened,
      { ...opened, size: 2 },
      { name: 'b', size: 3, color: 'red' },
    );

    expect(values).toEqual({ name: 'b', size: 2, color: 'red' });
  });

  it('should keep a whole group when the user changed one field of it', () => {
    const opened = { usesKey: true, key: 'old', name: 'a' };

    const values = reapplyFields(
      opened,
      { ...opened, key: 'mine' },
      { usesKey: false, key: '', name: 'b' },
      [['usesKey', 'key']],
    );

    expect(values).toEqual({ usesKey: true, key: 'mine', name: 'b' });
  });
});

describe('reapplyEntries', () => {
  interface Tag {
    key: string;
    value: string;
    note?: string;
  }
  const byKey = ({ key }: Tag) => key;

  it('should keep the added, changed and removed entries of both sides', () => {
    const opened = [
      { key: 'edited', value: '1' },
      { key: 'removed', value: '1' },
      { key: 'untouched', value: '1' },
      { key: 'gone', value: '1' },
    ];
    const current = [
      { key: 'edited', value: 'mine' },
      { key: 'untouched', value: '1' },
      { key: 'gone', value: '1' },
      { key: 'added', value: 'mine' },
    ];
    const reopened = [
      { key: 'edited', value: '1', note: 'elsewhere' },
      { key: 'removed', value: '1' },
      { key: 'untouched', value: 'elsewhere' },
      { key: 'new', value: 'elsewhere' },
    ];

    expect(reapplyEntries<Tag>(opened, current, reopened, byKey)).toEqual([
      { key: 'edited', value: 'mine', note: 'elsewhere' },
      { key: 'untouched', value: 'elsewhere' },
      { key: 'new', value: 'elsewhere' },
      { key: 'added', value: 'mine' },
    ]);
  });

  it('should bring back an entry that the user changed and somebody else removed', () => {
    const opened = [{ key: 'a', value: '1' }];
    const current = [{ key: 'a', value: 'mine' }];

    expect(reapplyEntries(opened, current, [], byKey)).toEqual(current);
  });

  it('should prefer the entry of the user when both sides added the same one', () => {
    const mine = [{ key: 'a', value: 'mine' }];

    expect(reapplyEntries([], mine, [{ key: 'a', value: 'elsewhere' }], byKey)).toEqual(mine);
  });
});

describe('errorsOfChanges', () => {
  const opened = { kind: 'queue', group: '', size: 0 };
  const errors = { group: 'Enter a group.', size: 'Too small.' };
  const sources = { group: ['kind', 'group'] as const };

  it('should keep every error of a form without a stored resource', () => {
    expect(errorsOfChanges(errors, opened, undefined, sources)).toEqual(errors);
  });

  it('should drop the errors of the values that the user left alone', () => {
    expect(errorsOfChanges(errors, { ...opened, size: -1 }, opened, sources)).toEqual({
      size: 'Too small.',
    });
  });

  it('should keep an error when a field that it depends on changed', () => {
    expect(errorsOfChanges(errors, { ...opened, kind: 'fifo' }, opened, sources)).toEqual({
      group: 'Enter a group.',
    });
  });
});
