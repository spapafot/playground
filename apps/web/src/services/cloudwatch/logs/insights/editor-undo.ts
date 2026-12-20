/** Typing within this long of the last keystroke belongs to the same undo step. */
export const TYPING_GROUP_MS = 1000;
/** The undo steps a tab keeps. */
export const MAX_UNDO_STEPS = 100;

/** The query editor's Undo and Redo steps (console-only, kept per query tab). */
export interface EditorHistory {
  /** Earlier texts, oldest first. */
  past: string[];
  /** Texts that Undo took back, the next one to redo last. */
  future: string[];
  /** When the last typed change was recorded; null after a change that was not typed. */
  lastTypedAt: number | null;
}

export const EMPTY_EDITOR_HISTORY: EditorHistory = { past: [], future: [], lastTypedAt: null };

/**
 * Records a change of the editor's text. Changes typed in quick succession are one step, so
 * Undo takes back a burst of typing rather than one character; other changes (a sample query,
 * Add stats, a saved query) are a step of their own.
 */
export function recordEdit(
  history: EditorHistory,
  previousText: string,
  now: number,
  isTyped: boolean,
): EditorHistory {
  const continuesTyping =
    isTyped && history.lastTypedAt !== null && now - history.lastTypedAt < TYPING_GROUP_MS;
  const past = continuesTyping
    ? history.past
    : [...history.past, previousText].slice(-MAX_UNDO_STEPS);
  return { past, future: [], lastTypedAt: isTyped ? now : null };
}

export interface HistoryStep {
  queryText: string;
  editorHistory: EditorHistory;
}

/** The text before the last step, or null when there is nothing to undo. */
export function undoEdit(history: EditorHistory, currentText: string): HistoryStep | null {
  const queryText = history.past.at(-1);
  if (queryText === undefined) return null;
  return {
    queryText,
    editorHistory: {
      past: history.past.slice(0, -1),
      future: [...history.future, currentText],
      lastTypedAt: null,
    },
  };
}

/** The text Undo last took back, or null when there is nothing to redo. */
export function redoEdit(history: EditorHistory, currentText: string): HistoryStep | null {
  const queryText = history.future.at(-1);
  if (queryText === undefined) return null;
  return {
    queryText,
    editorHistory: {
      past: [...history.past, currentText],
      future: history.future.slice(0, -1),
      lastTypedAt: null,
    },
  };
}
