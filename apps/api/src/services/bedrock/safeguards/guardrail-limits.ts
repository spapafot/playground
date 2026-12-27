import type {
  GetGuardrailResponse,
  GuardrailContentFilter,
  GuardrailContextualGroundingFilter,
  GuardrailPiiEntity,
} from '@aws-sdk/client-bedrock';

/** OFF, or the action of one direction: BLOCK, ANONYMIZE or NONE (it only detects). */
export type LimitedAction = 'OFF' | 'BLOCK' | 'ANONYMIZE' | 'NONE';

/**
 * A stored filter that is off, or that acts in another way than its entry says, for prompts or for
 * responses. No form sets this, and without a word about it the filter looks like an active one.
 */
export interface LimitedCheckDto {
  list:
    | 'contentFilters'
    | 'deniedTopics'
    | 'words'
    | 'profanityFilter'
    | 'piiEntities'
    | 'regexes'
    | 'contextualGrounding';
  /** The type, the name or the text of the entry. */
  entry: string;
  /** Null when the filter works as its entry says. */
  prompts: LimitedAction | null;
  responses: LimitedAction | null;
}

type Entry = Pick<
  GuardrailPiiEntity,
  'inputAction' | 'outputAction' | 'inputEnabled' | 'outputEnabled'
>;

function limitOf(
  isEnabled: boolean | undefined,
  action: LimitedAction | undefined,
  shownAction: string | undefined,
): LimitedAction | null {
  if (isEnabled === false) return 'OFF';
  return action && action !== shownAction ? action : null;
}

function limitsOf(
  entry: Entry,
  shownAction = 'BLOCK',
): Pick<LimitedCheckDto, 'prompts' | 'responses'> {
  return {
    prompts: limitOf(entry.inputEnabled, entry.inputAction, shownAction),
    responses: limitOf(entry.outputEnabled, entry.outputAction, shownAction),
  };
}

/** A direction without a strength checks nothing, so there is nothing to limit. */
function contentFilterLimits(filter: GuardrailContentFilter) {
  const { prompts, responses } = limitsOf(filter);
  return {
    prompts: filter.inputStrength === 'NONE' ? null : prompts,
    responses: filter.outputStrength === 'NONE' ? null : responses,
  };
}

/** The grounding check reads responses only. */
function groundingLimits({ enabled, action }: GuardrailContextualGroundingFilter) {
  return { prompts: null, responses: limitOf(enabled, action, 'BLOCK') };
}

export function toLimitedCheckDtos(guardrail: GetGuardrailResponse): LimitedCheckDto[] {
  const { contentPolicy, topicPolicy, wordPolicy, sensitiveInformationPolicy } = guardrail;
  const checks: LimitedCheckDto[] = [
    ...(contentPolicy?.filters ?? []).map((filter) => ({
      list: 'contentFilters' as const,
      entry: filter.type ?? '',
      ...contentFilterLimits(filter),
    })),
    ...(topicPolicy?.topics ?? []).map((topic) => ({
      list: 'deniedTopics' as const,
      entry: topic.name ?? '',
      ...limitsOf(topic),
    })),
    ...(wordPolicy?.words ?? []).map((word) => ({
      list: 'words' as const,
      entry: word.text ?? '',
      ...limitsOf(word),
    })),
    ...(wordPolicy?.managedWordLists ?? []).map((words) => ({
      list: 'profanityFilter' as const,
      entry: words.type ?? '',
      ...limitsOf(words),
    })),
    ...(sensitiveInformationPolicy?.piiEntities ?? []).map((entity) => ({
      list: 'piiEntities' as const,
      entry: entity.type ?? '',
      ...limitsOf(entity, entity.action),
    })),
    ...(sensitiveInformationPolicy?.regexes ?? []).map((regex) => ({
      list: 'regexes' as const,
      entry: regex.name ?? '',
      ...limitsOf(regex, regex.action),
    })),
    ...(guardrail.contextualGroundingPolicy?.filters ?? []).map((filter) => ({
      list: 'contextualGrounding' as const,
      entry: filter.type ?? '',
      ...groundingLimits(filter),
    })),
  ];
  return checks.filter(({ prompts, responses }) => prompts !== null || responses !== null);
}
