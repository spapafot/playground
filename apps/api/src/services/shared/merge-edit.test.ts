import { describe, expect, it } from 'vitest';
import {
  assertNotChangedByBoth,
  assertSameSwitch,
  isSameContent,
  mergeEdit,
  mergeList,
} from './merge-edit.js';

interface Settings {
  description?: string;
  threshold?: number;
  from?: string;
  to?: string;
  actions?: string[];
}

const SUBJECT = 'The rule';
const CONFLICT = 'The rule changed since you opened this page. Nothing was saved.';

describe('mergeEdit', () => {
  it('should change only what the user changed on top of the current settings', () => {
    // Arrange
    const loaded: Settings = { description: 'old', threshold: 1 };
    const current: Settings = { description: 'set elsewhere', threshold: 1 };
    const edited: Settings = { description: 'old', threshold: 2 };

    // Act
    const merged = mergeEdit(SUBJECT, { current, edited, loaded });

    // Assert
    expect(merged).toEqual({ description: 'set elsewhere', threshold: 2 });
  });

  it('should clear a field that the user emptied', () => {
    const loaded: Settings = { description: 'old', threshold: 1 };

    const merged = mergeEdit(SUBJECT, { current: loaded, edited: { threshold: 1 }, loaded });

    expect(merged).toStrictEqual({ threshold: 1 });
  });

  it('should apply the added and removed entries of a list to the current one', () => {
    // Arrange
    const loaded: Settings = { actions: ['a', 'b'] };
    const current: Settings = { actions: ['a', 'b', 'elsewhere'] };
    const edited: Settings = { actions: ['b', 'mine'] };

    // Act
    const merged = mergeEdit(SUBJECT, { current, edited, loaded }, { lists: { actions: {} } });

    // Assert
    expect(merged).toEqual({ actions: ['b', 'elsewhere', 'mine'] });
  });

  it('should replace the settings when the client does not say what it was built from', () => {
    const merged = mergeEdit<Settings>(
      SUBJECT,
      { current: { description: 'kept?', threshold: 1 }, edited: { threshold: 2 } },
      { units: ['threshold'] },
    );

    expect(merged).toEqual({ threshold: 2 });
  });

  describe('of fields that depend on each other', () => {
    const loaded: Settings = { from: '1', to: '2', threshold: 1 };
    const rules = { units: [['from', 'to']] } as const;

    it('should be refused when another one of them was changed elsewhere', () => {
      const current: Settings = { ...loaded, to: '4' };

      const save = () =>
        mergeEdit(SUBJECT, { current, edited: { ...loaded, from: '3' }, loaded }, rules);

      expect(save).toThrow(CONFLICT);
    });

    it('should save them as the form shows them when only other fields changed elsewhere', () => {
      const current: Settings = { ...loaded, threshold: 5 };

      const merged = mergeEdit(SUBJECT, { current, edited: { ...loaded, to: '9' }, loaded }, rules);

      expect(merged).toEqual({ from: '1', to: '9', threshold: 5 });
    });

    it('should keep the ones that were changed elsewhere when the user left them alone', () => {
      const current: Settings = { ...loaded, from: '3', to: '4' };

      const merged = mergeEdit(
        SUBJECT,
        { current, edited: { ...loaded, threshold: 7 }, loaded },
        rules,
      );

      expect(merged).toEqual({ from: '3', to: '4', threshold: 7 });
    });
  });
});

describe('mergeEdit of a field with settings of its own', () => {
  interface Nested {
    destination: { group: string; days?: number } | null;
  }
  const loaded: Nested = { destination: { group: 'a', days: 1 } };

  it('should change only the changed members', () => {
    const merged = mergeEdit<Nested>(
      SUBJECT,
      {
        current: { destination: { group: 'elsewhere', days: 1 } },
        edited: { destination: { group: 'a', days: 7 } },
        loaded,
      },
      { nested: ['destination'] },
    );

    expect(merged).toEqual({ destination: { group: 'elsewhere', days: 7 } });
  });

  it('should drop the settings when the user removed them', () => {
    const merged = mergeEdit<Nested>(
      SUBJECT,
      { current: loaded, edited: { destination: null }, loaded },
      { nested: ['destination'] },
    );

    expect(merged).toEqual({ destination: null });
  });
});

describe('mergeList', () => {
  const loaded = ['a', 'b'];

  it('should keep the order of the form when nobody else changed the list', () => {
    expect(mergeList(SUBJECT, { current: loaded, edited: ['b', 'a'], loaded })).toEqual(['b', 'a']);
  });

  it('should refuse two new entries in the place of the same old one', () => {
    const save = () =>
      mergeList(SUBJECT, { current: ['a', 'elsewhere'], edited: ['a', 'mine'], loaded });

    expect(save).toThrow(CONFLICT);
  });

  it('should take the same change of both sides', () => {
    const merged = mergeList(SUBJECT, { current: ['a', 'new'], edited: ['a', 'new'], loaded });

    expect(merged).toEqual(['a', 'new']);
  });

  it('should take an entry that both sides removed and one that one side added', () => {
    expect(mergeList(SUBJECT, { current: ['a'], edited: ['a', 'mine'], loaded })).toEqual([
      'a',
      'mine',
    ]);
  });

  it('should refuse to remove the last entry that somebody else left', () => {
    const save = (limits?: { fewest: number }) => () =>
      mergeList(SUBJECT, { current: ['a'], edited: ['b'], loaded }, limits);

    expect(save({ fewest: 1 })).toThrow(CONFLICT);
    expect(save()()).toEqual([]);
  });

  it('should refuse more entries than AWS takes', () => {
    const save = (most: number) => () =>
      mergeList(SUBJECT, { current: ['a', 'b', 'c'], edited: ['a', 'b', 'd'], loaded }, { most });

    expect(save(3)).toThrow(CONFLICT);
    expect(save(4)()).toEqual(['a', 'b', 'c', 'd']);
  });
});

describe('assertSameSwitch', () => {
  interface Logs {
    logging?: { level: string } | null;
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
    expect(save(ON, { logging: null }, ERRORS_ONLY)).toThrow('The logs changed');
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
    assertNotChangedByBoth(SUBJECT, { current, edited, loaded }, ['description', 'actions']);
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
      assertNotChangedByBoth(SUBJECT, { current, edited, loaded: opened }, [['from', 'to']]);

    expect(save({ from: '1', to: '7' }, { from: '2', to: '5' })).toThrow(CONFLICT);
    expect(save({ from: '1' }, { from: '2', to: '5' })).toThrow(CONFLICT);
    expect(save(opened, { from: '2', to: '5' })).not.toThrow();
  });
});

describe('isSameContent', () => {
  it('should not count the layout of a JSON document', () => {
    expect(isSameContent('{ "source": [ "a" ] }', '{"source":["a"]}')).toBe(true);
    expect(isSameContent('{ "source": [ "c" ] }', '{"source":["a"]}')).toBe(false);
  });

  it('should not count blanks around a text or between its words', () => {
    expect(isSameContent(' 0  2 * * *\n', '0 2 * * *')).toBe(true);
    expect(isSameContent('0 3 * * *', '0 2 * * *')).toBe(false);
  });

  it('should take the ways to say none for the same', () => {
    expect(isSameContent({ role: '', headers: {}, subnets: [] }, { role: undefined })).toBe(true);
    expect(isSameContent(null, undefined)).toBe(true);
  });

  it('should tell none from zero and from off', () => {
    expect(isSameContent({ retries: 0 }, {})).toBe(false);
    expect(isSameContent({ enabled: false }, {})).toBe(false);
  });
});
