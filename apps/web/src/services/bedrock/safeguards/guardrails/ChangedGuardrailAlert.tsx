import { ChangedElsewhereAlert } from '../../../../components/ChangedElsewhereAlert';
import {
  contentFilterLabel,
  piiTypeLabel,
  sensitiveActionLabel,
  strengthLabel,
} from '../safeguards-format';
import type { Guardrail, GuardrailLists } from '../safeguards-types';

const LIST_LABELS: Record<keyof GuardrailLists, string> = {
  contentFilters: 'Content filters',
  deniedTopics: 'Denied topics',
  words: 'Custom words and phrases',
  piiEntities: 'PII types',
  regexes: 'Regex patterns',
  contextualGrounding: 'Contextual grounding check',
  automatedReasoning: 'Automated Reasoning check',
};

function formatThreshold(threshold: number | null): string {
  return threshold === null ? 'off' : String(threshold);
}

/** One text per stored entry, with every value that the form edits. */
const DESCRIPTIONS: Record<keyof GuardrailLists, (guardrail: Guardrail) => string[]> = {
  contentFilters: ({ contentFilters }) =>
    contentFilters.map(
      ({ type, inputStrength, outputStrength }) =>
        `${contentFilterLabel(type)} (prompts ${strengthLabel(inputStrength)}, responses ${strengthLabel(outputStrength)})`,
    ),
  deniedTopics: ({ deniedTopics }) =>
    deniedTopics.map(({ name, definition, examples }) =>
      [`${name} (${definition}`, ...examples].join(' / ').concat(')'),
    ),
  words: ({ words }) => words,
  piiEntities: ({ piiEntities }) =>
    piiEntities.map(
      ({ type, action }) => `${piiTypeLabel(type)} (${sensitiveActionLabel(action)})`,
    ),
  regexes: ({ regexes }) =>
    regexes.map(
      ({ name, pattern, action, description }) =>
        `${name} (${[pattern, sensitiveActionLabel(action), description].filter(Boolean).join(', ')})`,
    ),
  contextualGrounding: ({ contextualGrounding }) =>
    contextualGrounding
      ? [
          `Grounding ${formatThreshold(contextualGrounding.groundingThreshold)}`,
          `Relevance ${formatThreshold(contextualGrounding.relevanceThreshold)}`,
        ]
      : [],
  automatedReasoning: ({ automatedReasoning }) =>
    automatedReasoning
      ? [
          ...automatedReasoning.policyArns,
          `Confidence threshold ${formatThreshold(automatedReasoning.confidenceThreshold)}`,
        ]
      : [],
};

interface ChangedGuardrailAlertProps {
  stored: Guardrail;
  /** The parts that the next save replaces with those of the form. */
  lists: ReadonlyArray<keyof GuardrailLists>;
}

/** Shown when a part of the guardrail that the user edits was changed elsewhere meanwhile. */
export function ChangedGuardrailAlert({ stored, lists }: ChangedGuardrailAlertProps) {
  return (
    <ChangedElsewhereAlert setting="The guardrail">
      Saving again replaces these settings with those of this form. Stored now:
      <ul>
        {lists.map((list) => {
          const entries = DESCRIPTIONS[list](stored);
          return (
            <li key={list}>
              {`${LIST_LABELS[list]}: ${entries.length > 0 ? entries.join('; ') : 'none'}`}
            </li>
          );
        })}
      </ul>
    </ChangedElsewhereAlert>
  );
}
