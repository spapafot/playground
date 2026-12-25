import { describe, expect, it, vi } from 'vitest';
import { applyTagsChange, saveTags } from './save-tags.js';

function tagCalls() {
  return { remove: vi.fn().mockResolvedValue({}), set: vi.fn().mockResolvedValue({}) };
}

describe('saveTags', () => {
  it('should keep a tag that was added elsewhere while the form was open', async () => {
    // Arrange
    const calls = tagCalls();
    const current = { team: 'a', old: 'x', elsewhere: '1' };

    // Act
    await saveTags(current, { tags: { team: 'b' }, loaded: { team: 'a', old: 'x' } }, calls);

    // Assert
    expect(calls.remove).toHaveBeenCalledExactlyOnceWith(['old']);
    expect(calls.set).toHaveBeenCalledExactlyOnceWith({ team: 'b' });
  });

  it('should make no call when nothing changed', async () => {
    const calls = tagCalls();

    await saveTags({ team: 'a' }, { tags: { team: 'a' } }, calls);

    expect(calls.remove).not.toHaveBeenCalled();
    expect(calls.set).not.toHaveBeenCalled();
  });

  it('should bring the removed tags back when the changed ones are refused', async () => {
    // Arrange
    const calls = tagCalls();
    calls.set.mockRejectedValueOnce(new Error('refused'));

    // Act
    const save = saveTags({ old: 'x' }, { tags: { team: 'b' } }, calls);

    // Assert
    await expect(save).rejects.toThrow('refused');
    expect(calls.set).toHaveBeenLastCalledWith({ old: 'x' });
  });
});

describe('applyTagsChange', () => {
  it('should save a tag that the user edited, also when it was removed elsewhere', () => {
    // Act
    const tags = applyTagsChange({}, { tags: { team: 'b' }, loaded: { team: 'a' } });

    // Assert
    expect(tags).toEqual({ team: 'b' });
  });

  it('should leave the tags alone that the user did not touch', () => {
    // Arrange: elsewhere "old" was removed, "team" changed and "added" added
    const current = { team: 'elsewhere', added: '1' };
    const loaded = { team: 'a', old: 'x' };

    // Act
    const tags = applyTagsChange(current, { tags: { ...loaded, mine: 'new' }, loaded });

    // Assert
    expect(tags).toEqual({ team: 'elsewhere', added: '1', mine: 'new' });
  });
});
