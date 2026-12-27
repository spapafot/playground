export const OTHER_CONTENT_TEXT =
  'The messages hold content other than text, such as images or cache points. Playground shows only the text and cannot change these messages.';

export const CACHE_POINT_TEXT =
  'This prompt has a cache point. Playground can keep it only while the prompt is a single user message without a system prompt.';

export function roleLabel(role: string): string {
  return role === 'assistant' ? 'Assistant' : 'User';
}
