import { act, renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { useListEdits } from './use-list-edits';

interface Skill {
  uri: string;
}

const mine: Skill = { uri: 'mine' };
const theirs: Skill = { uri: 'theirs' };
const other: Skill = { uri: 'other' };

function renderEdits(initialList: Skill[]) {
  const { result, rerender } = renderHook(({ list }) => useListEdits(list), {
    initialProps: { list: initialList },
  });
  const keyOf = (index: number) => result.current.entries[index]?.key ?? '';
  return { result, rerender, keyOf };
}

describe('useListEdits', () => {
  it('should add, change and remove entries and give each new one a key of its own', () => {
    // Arrange
    const { result, keyOf } = renderEdits([mine, other]);

    // Act
    act(() => result.current.add({ uri: '' }));
    act(() => result.current.add({ uri: '' }));
    const [first, second, last] = [keyOf(0), keyOf(1), keyOf(3)];
    act(() => {
      result.current.change(last, { uri: 'new' });
      result.current.remove(second);
      result.current.change(first, { uri: 'changed' });
    });

    // Assert
    expect(result.current.values).toEqual([{ uri: 'changed' }, { uri: '' }, { uri: 'new' }]);
    expect(new Set(result.current.entries.map(({ key }) => key)).size).toBe(3);
  });

  it('should keep what was added and removed elsewhere when the list is read again', () => {
    // Arrange
    const { result, rerender, keyOf } = renderEdits([mine, other]);
    act(() => result.current.remove(keyOf(0)));
    act(() => result.current.add({ uri: 'new' }));

    // Act: "other" was removed and "theirs" added elsewhere
    rerender({ list: [{ ...mine }, theirs] });

    // Assert
    expect(result.current.values).toEqual([theirs, { uri: 'new' }]);
  });

  it('should keep an entry that was changed here and removed elsewhere', () => {
    const { result, rerender, keyOf } = renderEdits([mine, other]);
    act(() => result.current.change(keyOf(1), { uri: 'changed' }));
    rerender({ list: [mine] });
    expect(result.current.values).toEqual([mine, { uri: 'changed' }]);
  });

  it('should tell equal entries apart', () => {
    const { result, keyOf } = renderEdits([mine, { ...mine }]);
    act(() => result.current.change(keyOf(1), other));
    expect(result.current.values).toEqual([mine, other]);
  });
});
