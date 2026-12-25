import { ChangedElsewhereAlert } from '../../../../components/ChangedElsewhereAlert';
import {
  contentFilterLabel,
  piiTypeLabel,
  sensitiveActionLabel,
  strengthLabel,
} from '../safeguards-format';
import type { Guardrail, GuardrailParts } from '../safeguards-types';
import { describeTiers } from './guardrail-tiers';

const PART_LABELS: Record<keyof GuardrailParts, string> = {
  contentFilters: 'Content filters',
  deniedTopics: 'Denied topics',
  words: 'Custom words and phrases',
  piiEntities: 'PII types',
  regexes: 'Regex patterns',
  contextualGrounding: 'Contextual grounding check',
  automatedReasoning: 'Automated Reasoning check',
  tiers: 'Safeguard tiers and guardrail profile',
  kmsKeyArn: 'KMS key',
};

function formatThreshold(threshold: number | null): string {
  return threshold === null ? 'off' : String(threshold);
}

/** One text per stored entry, with every value that the form edits. */
const DESCRIPTIONS: Record<keyof GuardrailParts, (guardrail: Guardrail) => string[]> = {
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
  tiers: ({ tiers }) => describeTiers(tiers),
  kmsKeyArn: ({ kmsKeyArn }) => (kmsKeyArn ? [kmsKeyArn] : []),
};

interface ChangedGuardrailAlertProps {
  stored: Guardrail;
  /** The parts that the next save replaces with those of the form. */
  parts: ReadonlyArray<keyof GuardrailParts>;
}

/** Shown when a part of the guardrail that the user edits was changed elsewhere meanwhile. */
export function ChangedGuardrailAlert({ stored, parts }: ChangedGuardrailAlertProps) {
  return (
    <ChangedElsewhereAlert setting="The guardrail">
      Saving again replaces these settings with those of this form. Stored now:
      <ul>
        {parts.map((part) => {
          const entries = DESCRIPTIONS[part](stored);
          return (
            <li key={part}>
              {`${PART_LABELS[part]}: ${entries.length > 0 ? entries.join('; ') : 'none'}`}
            </li>
          );
        })}
      </ul>
    </ChangedElsewhereAlert>
  );
}
