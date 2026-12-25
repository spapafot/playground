import { describe, expect, it } from 'vitest';
import { assertNotChangedByBoth, assertSameSwitch, mergeEdit } from './merge-edit.js';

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
    const merged = mergeEdit<Settings>(
      { description: 'kept?', threshold: 1 },
      { threshold: 2 },
      undefined,
    );

    expect(merged).toEqual({ threshold: 2 });
  });
});

describe('mergeEdit of a field with settings of its own', () => {
  interface Nested {
    destination: { group: string; days?: number } | null;
  }
  const loaded: Nested = { destination: { group: 'a', days: 1 } };

  it('should change only the changed members', () => {
    const merged = mergeEdit<Nested>(
      { destination: { group: 'elsewhere', days: 1 } },
      { destination: { group: 'a', days: 7 } },
      loaded,
      { nested: ['destination'] },
    );

    expect(merged).toEqual({ destination: { group: 'elsewhere', days: 7 } });
  });

  it('should take the settings of the form when they were removed on one side', () => {
    const nested = { nested: ['destination'] } as const;
    const edited: Nested = { destination: { group: 'a', days: 7 } };

    expect(mergeEdit<Nested>({ destination: null }, edited, loaded, nested)).toEqual(edited);
    expect(mergeEdit<Nested>(loaded, { destination: null }, loaded, nested)).toEqual({
      destination: null,
    });
  });
});

describe('assertSameSwitch', () => {
  interface Logs {
    logging?: { level: string };
  }
  const ON: Logs = { logging: { level: 'INFO' } };
  const ERRORS_ONLY: Logs = { logging: { level: 'ERROR' } };
  const OFF: Logs = {};

  function save(loaded: Logs, current: Logs, edited: Logs) {
    return () => assertSameSwitch('The logs', { current, edited, loaded }, 'logging');
  }

  it('should refuse an edit of settings that were switched on or off elsewhere', () => {
    expect(save(ON, OFF, ERRORS_ONLY)).toThrow('The logs changed');
    expect(save(OFF, ON, ERRORS_ONLY)).toThrow('The logs changed');
  });

  it('should take an untouched setting, the same switch and a change of its details', () => {
    expect(save(ON, OFF, ON)).not.toThrow();
    expect(save(ON, OFF, OFF)).not.toThrow();
    expect(save(ON, ERRORS_ONLY, OFF)).not.toThrow();
  });
});

describe('assertNotChangedByBoth', () => {
  const loaded: Settings = { description: 'old', actions: ['a'] };

  function check(current: Settings, edited: Settings): void {
    assertNotChangedByBoth('The rule', { current, edited, loaded }, ['description', 'actions']);
  }

  it('should refuse a save when the user and somebody else changed the same field', () => {
    expect(() => check({ ...loaded, actions: ['b'] }, { ...loaded, actions: ['a', 'c'] })).toThrow(
      expect.objectContaining({ name: 'ChangedSinceOpened' }) as Error,
    );
  });

  it('should take a save when only one side changed a field, or both to the same value', () => {
    expect(() =>
      check({ ...loaded, actions: ['b'] }, { ...loaded, description: 'new' }),
    ).not.toThrow();
    expect(() => check({ ...loaded, actions: ['b'] }, { ...loaded, actions: ['b'] })).not.toThrow();
  });

  it('should take a group of fields as one', () => {
    interface Range {
      from: string;
      to?: string;
    }
    const opened: Range = { from: '1', to: '5' };
    const save = (current: Range, edited: Range) => () =>
      assertNotChangedByBoth('The rule', { current, edited, loaded: opened }, [['from', 'to']]);

    expect(save({ from: '1', to: '7' }, { from: '2', to: '5' })).toThrow('The rule changed');
    expect(save({ from: '1' }, { from: '2', to: '5' })).toThrow('The rule changed');
    expect(save(opened, { from: '2', to: '5' })).not.toThrow();
  });

  it('should not count the layout of a JSON document as a change', () => {
    const save = (stored: string, typed: string) => () =>
      assertNotChangedByBoth(
        'The rule',
        {
          current: { pattern: stored },
          edited: { pattern: typed },
          loaded: { pattern: '{"source":["a"]}' },
        },
        ['pattern'],
      );

    expect(save('{ "source": [ "a" ] }', '{"source":["b"]}')).not.toThrow();
    expect(save('{ "source": [ "c" ] }', '{"source":["b"]}')).toThrow('The rule changed');
  });

  it('should take an empty text for the same as none', () => {
    const save = (now: string | undefined) => () =>
      assertNotChangedByBoth<{ pattern?: string }>(
        'The rule',
        { current: { pattern: now }, edited: { pattern: '{"a":[1]}' }, loaded: { pattern: '' } },
        ['pattern'],
      );

    expect(save(undefined)).not.toThrow();
    expect(save('{"b":[1]}')).toThrow('The rule changed');
  });

  it('should not count blanks around a text or between its words as a change', () => {
    const save = (stored: string, opened: string) => () =>
      assertNotChangedByBoth(
        'The rule',
        { current: { cron: stored }, edited: { cron: '0 5 * * *' }, loaded: { cron: opened } },
        ['cron'],
      );

    expect(save(' 0  2 * * *\n', '0 2 * * *')).not.toThrow();
    expect(save('0 3 * * *', '0 2 * * *')).toThrow('The rule changed');
  });
});
