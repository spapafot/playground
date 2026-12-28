import type { PromptInputProps } from '@cloudscape-design/components/prompt-input';
import { useState } from 'react';

type KeyDownHandler = NonNullable<PromptInputProps['onKeyDown']>;

/**
 * Arrow up and arrow down go through the prompts that were sent, and Escape clears the field. In a
 * text that was typed, the arrows keep moving the caret.
 */
export function usePromptHistory(
  prompts: readonly string[],
  value: string,
  onChange: (value: string) => void,
): KeyDownHandler {
  const [shownIndex, setShownIndex] = useState<number | null>(null);

  return (event) => {
    const { key } = event.detail;
    if (key === 'Escape') {
      onChange('');
      return;
    }
    if (key !== 'ArrowUp' && key !== 'ArrowDown') return;
    const isBrowsing = value !== '' && shownIndex !== null && prompts[shownIndex] === value;
    if (value !== '' && !isBrowsing) return;
    const position = isBrowsing ? shownIndex : prompts.length;
    const next = key === 'ArrowUp' ? position - 1 : position + 1;
    if (next < 0 || next > prompts.length) return;
    event.preventDefault();
    setShownIndex(next);
    onChange(prompts[next] ?? '');
  };
}
