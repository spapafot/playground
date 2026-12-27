import type {
  CreateGuardrailCommandInput,
  GetGuardrailResponse,
  GuardrailContentFilterConfig,
  GuardrailContextualGroundingFilterConfig,
  GuardrailPiiEntityConfig,
  GuardrailRegexConfig,
  GuardrailTopicConfig,
  GuardrailWordConfig,
  UpdateGuardrailCommandInput,
} from '@aws-sdk/client-bedrock';
import { assertLoadedState } from '../../shared/loaded-state.js';
import {
  type GuardrailConfigInput,
  type GuardrailDto,
  tierConfigOf,
  type TierName,
} from './guardrails-service.js';

/** The parts of a guardrail that go in as a whole, and how an error message names them. */
const PART_LABELS = {
  contentFilters: 'content filters',
  deniedTopics: 'denied topics',
  words: 'custom words',
  piiEntities: 'PII types',
  regexes: 'regex patterns',
  contextualGrounding: 'contextual grounding check',
  automatedReasoning: 'Automated Reasoning check',
  tiers: 'safeguard tiers and guardrail profile',
  kmsKeyArn: 'KMS key',
} as const;

type GuardrailPart = keyof typeof PART_LABELS;

/** The parts as the GET route answered them, for a form that was opened with them. */
export type LoadedGuardrailParts = Partial<Pick<GuardrailDto, GuardrailPart>>;

type Topic = NonNullable<GuardrailConfigInput['deniedTopics']>[number];
type Regex = NonNullable<GuardrailConfigInput['regexes']>[number];

/** A renamed entry names the one it was, so that it keeps the settings the form does not show. */
interface Renamed {
  storedName?: string;
}

/**
 * What to change in the working draft. A field that is left out stays as it is; an empty text or
 * list and null remove what is stored.
 */
export interface GuardrailUpdateInput extends Partial<
  Omit<
    GuardrailConfigInput,
    'deniedTopics' | 'regexes' | 'contextualGrounding' | 'automatedReasoning' | 'kmsKeyArn'
  >
> {
  deniedTopics?: Array<Topic & Renamed>;
  regexes?: Array<Regex & Renamed>;
  contextualGrounding?: GuardrailConfigInput['contextualGrounding'] | null;
  automatedReasoning?: GuardrailConfigInput['automatedReasoning'] | null;
  kmsKeyArn?: string | null;
  /** The state of the parts that the form was opened with. A save from an older one is refused. */
  loaded?: LoadedGuardrailParts;
}

function nonEmpty<Item>(items: Item[]): Item[] | undefined {
  return items.length > 0 ? items : undefined;
}

/** Refuses a part that the form built from a state that is no longer the stored one. */
export function assertLoadedParts(current: GuardrailDto, input: GuardrailUpdateInput): void {
  for (const part of Object.keys(PART_LABELS) as GuardrailPart[]) {
    if (input[part] !== undefined) {
      assertLoadedState(
        `The ${PART_LABELS[part]} of guardrail ${current.name}`,
        input.loaded?.[part],
        current[part],
      );
    }
  }
}

type ActionEntry = Pick<GuardrailPiiEntityConfig, 'action' | 'inputAction' | 'outputAction'>;

/**
 * The actions for prompts and for responses, which the form does not show. One that was the same
 * as the general action follows it; one that was set apart stays.
 */
function keptActions(
  stored: ActionEntry | undefined,
  action: ActionEntry['action'],
): Partial<ActionEntry> {
  if (!stored) return {};
  const follow = (specific: ActionEntry['action']) =>
    specific === stored.action ? action : specific;
  return {
    ...(stored.inputAction && { inputAction: follow(stored.inputAction) }),
    ...(stored.outputAction && { outputAction: follow(stored.outputAction) }),
  };
}

/** The stored entry, also when somebody else gave it the new name first. */
function storedEntry<Entry extends { name: string | undefined }>(
  stored: Entry[],
  { storedName, name }: Renamed & { name: string },
): Entry | undefined {
  return (
    stored.find((entry) => entry.name === storedName) ?? stored.find((entry) => entry.name === name)
  );
}

function contentPolicyConfig(
  { contentPolicy }: GetGuardrailResponse,
  filters: GuardrailUpdateInput['contentFilters'],
  tierName: TierName | undefined,
): CreateGuardrailCommandInput['contentPolicyConfig'] {
  const stored: GuardrailContentFilterConfig[] = contentPolicy?.filters ?? [];
  const next = filters
    ? filters.map((filter) => ({
        ...stored.find(({ type }) => type === filter.type),
        ...filter,
      }))
    : stored;
  return next.length > 0
    ? { filtersConfig: next, tierConfig: tierConfigOf(tierName) ?? contentPolicy?.tier }
    : undefined;
}

function topicPolicyConfig(
  { topicPolicy }: GetGuardrailResponse,
  topics: GuardrailUpdateInput['deniedTopics'],
  tierName: TierName | undefined,
): CreateGuardrailCommandInput['topicPolicyConfig'] {
  const stored = (topicPolicy?.topics ?? []).map((topic): GuardrailTopicConfig => ({
    ...topic,
    type: topic.type ?? 'DENY',
  }));
  const next = topics
    ? topics.map((topic): GuardrailTopicConfig => ({
        ...storedEntry(stored, topic),
        name: topic.name,
        definition: topic.definition,
        examples: nonEmpty(topic.examples ?? []),
        type: 'DENY',
      }))
    : stored;
  return next.length > 0
    ? { topicsConfig: next, tierConfig: tierConfigOf(tierName) ?? topicPolicy?.tier }
    : undefined;
}

function wordPolicyConfig(
  { wordPolicy }: GetGuardrailResponse,
  words: string[] | undefined,
  profanityFilter: boolean | undefined,
): CreateGuardrailCommandInput['wordPolicyConfig'] {
  const storedWords: GuardrailWordConfig[] = wordPolicy?.words ?? [];
  const storedLists = wordPolicy?.managedWordLists ?? [];
  const nextWords = words
    ? words.map((text) => storedWords.find((word) => word.text === text) ?? { text })
    : storedWords;
  const hasProfanityList = storedLists.some(({ type }) => type === 'PROFANITY');
  let nextLists = storedLists;
  if (profanityFilter === false) nextLists = storedLists.filter(({ type }) => type !== 'PROFANITY');
  else if (profanityFilter && !hasProfanityList) {
    nextLists = [...storedLists, { type: 'PROFANITY' }];
  }
  if (nextWords.length === 0 && nextLists.length === 0) return undefined;
  return { wordsConfig: nonEmpty(nextWords), managedWordListsConfig: nonEmpty(nextLists) };
}

function sensitiveInformationPolicyConfig(
  { sensitiveInformationPolicy }: GetGuardrailResponse,
  piiEntities: GuardrailUpdateInput['piiEntities'],
  regexes: GuardrailUpdateInput['regexes'],
): CreateGuardrailCommandInput['sensitiveInformationPolicyConfig'] {
  const storedEntities: GuardrailPiiEntityConfig[] = sensitiveInformationPolicy?.piiEntities ?? [];
  const storedRegexes: GuardrailRegexConfig[] = sensitiveInformationPolicy?.regexes ?? [];
  const nextEntities = piiEntities
    ? piiEntities.map((entity) => {
        const stored = storedEntities.find(({ type }) => type === entity.type);
        return { ...stored, ...entity, ...keptActions(stored, entity.action) };
      })
    : storedEntities;
  const nextRegexes = regexes
    ? regexes.map(({ storedName, ...regex }) => {
        const stored = storedEntry(storedRegexes, { storedName, name: regex.name });
        return {
          ...stored,
          ...regex,
          description: regex.description || undefined,
          ...keptActions(stored, regex.action),
        };
      })
    : storedRegexes;
  if (nextEntities.length === 0 && nextRegexes.length === 0) return undefined;
  return { piiEntitiesConfig: nonEmpty(nextEntities), regexesConfig: nonEmpty(nextRegexes) };
}

function groundingPolicyConfig(
  { contextualGroundingPolicy }: GetGuardrailResponse,
  grounding: GuardrailUpdateInput['contextualGrounding'],
  tierName: TierName | undefined,
): CreateGuardrailCommandInput['contextualGroundingPolicyConfig'] {
  const stored: GuardrailContextualGroundingFilterConfig[] =
    contextualGroundingPolicy?.filters ?? [];
  const thresholds = [
    { type: 'GROUNDING' as const, threshold: grounding?.groundingThreshold },
    { type: 'RELEVANCE' as const, threshold: grounding?.relevanceThreshold },
  ];
  const next =
    grounding === undefined
      ? stored
      : thresholds.flatMap(({ type, threshold }) =>
          threshold === undefined
            ? []
            : [{ ...stored.find((filter) => filter.type === type), type, threshold }],
        );
  return next.length > 0
    ? {
        filtersConfig: next,
        tierConfig: tierConfigOf(tierName) ?? contextualGroundingPolicy?.tier,
      }
    : undefined;
}

function reasoningPolicyConfig(
  { automatedReasoningPolicy }: GetGuardrailResponse,
  reasoning: GuardrailUpdateInput['automatedReasoning'],
): CreateGuardrailCommandInput['automatedReasoningPolicyConfig'] {
  if (reasoning) {
    return reasoning.policyArns.length > 0
      ? { policies: reasoning.policyArns, confidenceThreshold: reasoning.confidenceThreshold }
      : undefined;
  }
  const policies = automatedReasoningPolicy?.policies ?? [];
  if (reasoning === null || policies.length === 0) return undefined;
  return { policies, confidenceThreshold: automatedReasoningPolicy?.confidenceThreshold };
}

/** The guardrail profile, where null removes the stored one. */
function crossRegionConfig(
  { crossRegionDetails }: GetGuardrailResponse,
  tiers: GuardrailUpdateInput['tiers'],
): CreateGuardrailCommandInput['crossRegionConfig'] {
  const guardrailProfileIdentifier = tiers
    ? tiers.guardrailProfileId
    : (crossRegionDetails?.guardrailProfileArn ?? crossRegionDetails?.guardrailProfileId);
  return guardrailProfileIdentifier ? { guardrailProfileIdentifier } : undefined;
}

/**
 * The whole UpdateGuardrail request. UpdateGuardrail replaces the working draft and drops what a
 * request leaves out, so everything the input does not change goes in as it is stored, with the
 * settings that no form shows, such as the actions and modalities.
 */
export function toUpdateGuardrailInput(
  current: GetGuardrailResponse,
  input: GuardrailUpdateInput,
): UpdateGuardrailCommandInput {
  const { tiers } = input;
  return {
    guardrailIdentifier: current.guardrailId,
    name: input.name ?? current.name,
    description: (input.description ?? current.description) || undefined,
    blockedInputMessaging: input.blockedInputMessaging ?? current.blockedInputMessaging,
    blockedOutputsMessaging: input.blockedOutputsMessaging ?? current.blockedOutputsMessaging,
    contentPolicyConfig: contentPolicyConfig(current, input.contentFilters, tiers?.contentFilters),
    topicPolicyConfig: topicPolicyConfig(current, input.deniedTopics, tiers?.deniedTopics),
    wordPolicyConfig: wordPolicyConfig(current, input.words, input.profanityFilter),
    sensitiveInformationPolicyConfig: sensitiveInformationPolicyConfig(
      current,
      input.piiEntities,
      input.regexes,
    ),
    contextualGroundingPolicyConfig: groundingPolicyConfig(
      current,
      input.contextualGrounding,
      tiers?.contextualGrounding,
    ),
    automatedReasoningPolicyConfig: reasoningPolicyConfig(current, input.automatedReasoning),
    crossRegionConfig: crossRegionConfig(current, tiers),
    kmsKeyId: input.kmsKeyArn === undefined ? current.kmsKeyArn : (input.kmsKeyArn ?? undefined),
  };
}
