export const OTHER_CONTENT_TEXT =
  'The messages hold content other than text, such as images or cache points. Playground shows only the text and cannot change these messages.';

export function roleLabel(role: string): string {
  return role === 'assistant' ? 'Assistant' : 'User';
}
