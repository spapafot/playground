/**
 * What a form sends for a text: without the blanks and line breaks around it, but a stored text
 * exactly as it is. If both were tidied before they are compared, a user who takes a line break out
 * of a stored text would have changed nothing.
 */
export function typedText(
  text: string,
  ...storedTexts: readonly (string | null | undefined)[]
): string {
  return storedTexts.includes(text) ? text : text.trim();
}

/** The names of a text that has one in each line. */
export function linesOf(text: string): string[] {
  return text
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);
}

/** As `typedText`, for a list that the form shows with one name in each line. */
export function typedNames(text: string, stored: readonly string[] = []): string[] {
  return text === stored.join('\n') ? [...stored] : linesOf(text);
}
