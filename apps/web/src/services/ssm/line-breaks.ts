const ANY_LINE_BREAK = /\r\n?|\n/g;
const WINDOWS_LINE_BREAK = '\r\n';

export function hasLineBreaks(text: string): boolean {
  return /[\r\n]/.test(text);
}

/** As a text area holds it. With other line breaks React would set the text on every key press. */
export function toTextareaValue(text: string): string {
  return text.replace(ANY_LINE_BREAK, '\n');
}

/**
 * A text area makes "\n" of every line break, which would change each line of a stored Windows
 * text with the first key press. This puts the line breaks of the stored text back.
 */
export function withLineBreaksOf(stored: string, edited: string): string {
  if (toTextareaValue(stored) === toTextareaValue(edited)) return stored;
  const storedBreaks = stored.match(ANY_LINE_BREAK) ?? [];
  const isWindowsText =
    storedBreaks.length > 0 && storedBreaks.every((lineBreak) => lineBreak === WINDOWS_LINE_BREAK);
  return isWindowsText ? edited.replace(ANY_LINE_BREAK, WINDOWS_LINE_BREAK) : edited;
}
