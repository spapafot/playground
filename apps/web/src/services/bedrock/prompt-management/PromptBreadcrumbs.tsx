import type { Breadcrumb, RouteChromeProps } from '../../types';
import { usePrompt } from './prompt-queries';

// The crumbs after "Amazon Bedrock": "Prompt Management" > the prompt > the page
const PROMPT_CRUMB_INDEX = 1;

/** Swaps in the prompt's name once loaded; the id shows until then. */
export function PromptBreadcrumbs({ params, defaultItems, render }: RouteChromeProps<Breadcrumb>) {
  const { data: prompt } = usePrompt(params.promptId ?? '');
  if (!prompt) return render(defaultItems);
  return render(
    defaultItems.map((item, index) =>
      index === PROMPT_CRUMB_INDEX ? { ...item, text: prompt.name } : item,
    ),
  );
}
