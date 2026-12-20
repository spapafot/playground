import { describe, expect, it } from 'vitest';

import {
  EMPTY_EDITOR_HISTORY,
  recordEdit,
  redoEdit,
  TYPING_GROUP_MS,
  undoEdit,
} from './editor-undo';

const START = 1_000_000;

describe('editor undo', () => {
  it('should group quick typing into one step and keep other changes apart', () => {
    // Arrange
    let history = recordEdit(EMPTY_EDITOR_HISTORY, 'a', START, true);
    history = recordEdit(history, 'ab', START + TYPING_GROUP_MS - 1, true);

    // Act
    const afterPause = recordEdit(history, 'abc', START + 3 * TYPING_GROUP_MS, true);
    const afterSample = recordEdit(history, 'abc', START + TYPING_GROUP_MS, false);

    // Assert
    expect(history.past).toEqual(['a']);
    expect(afterPause.past).toEqual(['a', 'abc']);
    expect(afterSample).toEqual({ past: ['a', 'abc'], future: [], lastTypedAt: null });
  });

  it('should undo and redo steps in turn', () => {
    // Arrange
    const history = recordEdit(EMPTY_EDITOR_HISTORY, 'first', START, false);

    // Act
    const undone = undoEdit(history, 'second');
    const redone = undone && redoEdit(undone.editorHistory, undone.queryText);

    // Assert
    expect(undone?.queryText).toBe('first');
    expect(redone?.queryText).toBe('second');
    expect(redone?.editorHistory.past).toEqual(['first']);
    expect(undoEdit(EMPTY_EDITOR_HISTORY, 'x')).toBeNull();
    expect(redoEdit(history, 'second')).toBeNull();
  });

  it('should drop the redo steps after a new change', () => {
    // Arrange
    const undone = undoEdit(recordEdit(EMPTY_EDITOR_HISTORY, 'first', START, false), 'second');

    // Act
    const history = recordEdit(undone?.editorHistory ?? EMPTY_EDITOR_HISTORY, 'first', START, true);

    // Assert
    expect(history.future).toEqual([]);
  });
});
