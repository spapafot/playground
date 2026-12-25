import { describe, expect, it } from 'vitest';

import {
  errorsOfChanges,
  keepStored,
  reapplyEntries,
  reapplyFields,
  replacedValues,
} from './edited-form';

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

describe('keepStored', () => {
  const stored = { duration: 'PT120M', days: 2, target: { age: 90, input: 'a' }, list: ['b', 'a'] };
  const opened = { duration: 'PT2H', days: 2, target: { age: 60, input: 'a' }, list: ['a', 'b'] };

  it('should keep the stored spelling of every setting that the user left alone', () => {
    const edited = { ...opened, days: 3, target: { ...opened.target, input: 'mine' } };

    expect(keepStored(stored, opened, edited)).toEqual({
      ...stored,
      days: 3,
      target: { age: 90, input: 'mine' },
    });
  });

  it('should add and clear settings as the user did', () => {
    interface Settings {
      name: string;
      note?: string;
      color?: string;
    }
    const before: Settings = { name: 'a', note: 'old' };

    const settings = keepStored(before, before, { name: 'a', color: 'red' });

    expect(settings).toEqual({ name: 'a', note: undefined, color: 'red' });
  });
});

describe('replacedValues', () => {
  it('should name what changed elsewhere and what the form does not show', () => {
    const opened = { Name: 'a', Size: '1', Color: 'red', Note: 'old' };
    const stored = { Name: 'b', Size: '2', Color: 'red' };
    const shown = { Name: 'b', Size: '3', Color: 'blue', Note: 'mine' };

    expect(replacedValues(opened, stored, shown)).toEqual([
      { label: 'Size', text: '2' },
      { label: 'Note', text: '' },
    ]);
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
