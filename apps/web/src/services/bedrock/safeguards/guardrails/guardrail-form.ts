import { changedFields } from '../../../../utils/changed-fields';
import { toTagMap, type TagDraft } from '../../../../utils/tags';
import { validateBedrockTags } from '../../components/bedrock-tags';
import {
  DEFAULT_KMS_KEY,
  toKmsKeyArn,
  validateKmsKeyDraft,
  type KmsKeyDraft,
} from '../../components/kms-key-draft';
import { HARMFUL_CATEGORIES, parsePolicyArn } from '../safeguards-format';
import type {
  ContentFilterType,
  DeniedTopic,
  FilterStrength,
  Guardrail,
  GuardrailChanges,
  GuardrailInput,
  GuardrailParts,
  GuardrailPolicies,
  GuardrailTier,
  GuardrailTiers,
  HarmfulCategory,
  LimitedCheck,
  SensitiveAction,
  TieredPolicy,
} from '../safeguards-types';
import {
  CLASSIC_TIERS,
  DEFAULT_GUARDRAIL_PROFILE,
  lacksProfile,
  MAX_DEFINITION_LENGTH,
  TIERED_POLICIES,
} from './guardrail-tiers';
import { renameLimits } from './limited-checks';

/** The wizard's steps, in the console's order. */
export const GUARDRAIL_STEP = {
  details: 0,
  contentFilters: 1,
  deniedTopics: 2,
  wordFilters: 3,
  sensitiveInformation: 4,
  contextualGrounding: 5,
  automatedReasoning: 6,
  review: 7,
} as const;

export type GuardrailStepIndex = (typeof GUARDRAIL_STEP)[keyof typeof GUARDRAIL_STEP];

export const GUARDRAIL_STEP_TITLES: readonly string[] = [
  'Provide guardrail details',
  'Configure content filters',
  'Add denied topics',
  'Add word filters',
  'Add sensitive information filters',
  'Add contextual grounding check',
  'Add Automated Reasoning check',
  'Review and create',
];

export const DEFAULT_BLOCKED_MESSAGE = 'Sorry, the model cannot answer this question.';
const DEFAULT_GROUNDING_THRESHOLD = '0.7';
const DEFAULT_STRENGTH: FilterStrength = 'HIGH';

export const MAX_NAME_LENGTH = 50;
export const MAX_DESCRIPTION_LENGTH = 200;
export const MAX_MESSAGE_LENGTH = 500;
export const MAX_TOPICS = 30;
export const MAX_TOPIC_NAME_LENGTH = 100;
export const MAX_TOPIC_EXAMPLES = 5;
export const MAX_TOPIC_EXAMPLE_LENGTH = 100;
export const MAX_WORD_LENGTH = 100;
export const MAX_REGEXES = 10;
const MAX_REGEX_NAME_LENGTH = 100;
const MAX_REGEX_PATTERN_LENGTH = 500;
const MAX_REGEX_DESCRIPTION_LENGTH = 1000;
export const MAX_REASONING_POLICIES = 2;
const MAX_GROUNDING_THRESHOLD = 0.99;
const MAX_CONFIDENCE_THRESHOLD = 1;

// Bedrock's patterns for guardrail and denied topic names
const NAME_PATTERN = /^[0-9a-zA-Z-_]+$/;
const TOPIC_NAME_PATTERN = /^[0-9a-zA-Z-_ !?.]+$/;

export interface CategoryStrengths {
  input: FilterStrength;
  output: FilterStrength;
}

export interface PiiRow {
  /** Empty until a type is chosen. */
  type: string;
  action: SensitiveAction;
}

/** The name an entry of the draft is stored under. A renamed one is still the same entry. */
interface StoredEntry {
  storedName?: string;
}

export interface RegexRow extends StoredEntry {
  name: string;
  pattern: string;
  action: SensitiveAction;
  description: string;
}

export interface DeniedTopicRow extends DeniedTopic, StoredEntry {}

export interface ReasoningPolicyRow {
  /** Empty until a policy is chosen. */
  policyId: string;
  /** The chosen version's ARN; empty until a version is chosen. */
  versionArn: string;
}

export interface GuardrailFormValues {
  name: string;
  description: string;
  blockedInputMessaging: string;
  sameMessageForResponses: boolean;
  blockedOutputsMessaging: string;
  crossRegionEnabled: boolean;
  /** Kept while Cross-Region inference is off, so that turning it on again finds it. */
  guardrailProfileId: string;
  kmsKey: KmsKeyDraft;
  tags: TagDraft[];
  harmfulCategoriesEnabled: boolean;
  harmfulCategories: Record<HarmfulCategory, CategoryStrengths>;
  promptAttackEnabled: boolean;
  promptAttackStrength: FilterStrength;
  /** The filters that the draft holds. One of these stays when its strengths are None. */
  storedFilterTypes: readonly string[];
  /** Shown next to the entries; a save keeps them as they are stored. */
  limitedChecks: readonly LimitedCheck[];
  deniedTopics: DeniedTopicRow[];
  profanityFilter: boolean;
  words: string[];
  piiEntities: PiiRow[];
  regexes: RegexRow[];
  groundingEnabled: boolean;
  groundingThreshold: string;
  relevanceEnabled: boolean;
  relevanceThreshold: string;
  automatedReasoningEnabled: boolean;
  reasoningPolicies: ReasoningPolicyRow[];
  confidenceThreshold: string;
  /** What the form shows, also for a policy without entries, which stores no tier. */
  tiers: Record<TieredPolicy, GuardrailTier>;
}

export interface DetailsErrors {
  name?: string;
  description?: string;
  blockedInputMessaging?: string;
  blockedOutputsMessaging?: string;
  kmsKeyArn?: string;
  tags: Array<string | null>;
}

export interface RegexErrors {
  name?: string;
  pattern?: string;
  description?: string;
}

export interface SensitiveInformationErrors {
  piiEntities: Array<string | null>;
  regexes: RegexErrors[];
}

export interface GroundingErrors {
  groundingThreshold?: string;
  relevanceThreshold?: string;
}

export interface ReasoningErrors {
  policies?: string;
  rows: Array<{ policy?: string; version?: string }>;
  confidenceThreshold?: string;
}

export interface TopicErrors {
  name?: string;
  definition?: string;
  examples?: string;
}

function allCategories(strength: FilterStrength): Record<HarmfulCategory, CategoryStrengths> {
  return Object.fromEntries(
    HARMFUL_CATEGORIES.map((category) => [category, { input: strength, output: strength }]),
  ) as Record<HarmfulCategory, CategoryStrengths>;
}

export function defaultGuardrailValues(): GuardrailFormValues {
  return {
    name: '',
    description: '',
    blockedInputMessaging: DEFAULT_BLOCKED_MESSAGE,
    sameMessageForResponses: true,
    blockedOutputsMessaging: DEFAULT_BLOCKED_MESSAGE,
    crossRegionEnabled: false,
    guardrailProfileId: DEFAULT_GUARDRAIL_PROFILE,
    kmsKey: DEFAULT_KMS_KEY,
    tags: [],
    harmfulCategoriesEnabled: false,
    harmfulCategories: allCategories(DEFAULT_STRENGTH),
    promptAttackEnabled: false,
    promptAttackStrength: DEFAULT_STRENGTH,
    storedFilterTypes: [],
    limitedChecks: [],
    deniedTopics: [],
    profanityFilter: false,
    words: [],
    piiEntities: [],
    regexes: [],
    groundingEnabled: false,
    groundingThreshold: DEFAULT_GROUNDING_THRESHOLD,
    relevanceEnabled: false,
    relevanceThreshold: DEFAULT_GROUNDING_THRESHOLD,
    automatedReasoningEnabled: false,
    reasoningPolicies: [],
    confidenceThreshold: '',
    tiers: CLASSIC_TIERS,
  };
}

function asStrength(value: string): FilterStrength {
  return value === 'LOW' || value === 'MEDIUM' || value === 'HIGH' ? value : 'NONE';
}

function asSensitiveAction(value: string): SensitiveAction {
  return value === 'ANONYMIZE' || value === 'NONE' ? value : 'BLOCK';
}

function thresholdText(value: number | null | undefined): string {
  return value === null || value === undefined ? DEFAULT_GROUNDING_THRESHOLD : String(value);
}

/** The working draft as wizard values, for the edit wizard. */
export function valuesFromGuardrail(guardrail: Guardrail): GuardrailFormValues {
  const defaults = defaultGuardrailValues();
  const harmful = guardrail.contentFilters.filter((filter) => filter.type !== 'PROMPT_ATTACK');
  const promptAttack = guardrail.contentFilters.find((filter) => filter.type === 'PROMPT_ATTACK');
  const harmfulCategories = harmful.length > 0 ? allCategories('NONE') : defaults.harmfulCategories;
  for (const filter of harmful) {
    if ((HARMFUL_CATEGORIES as readonly string[]).includes(filter.type)) {
      harmfulCategories[filter.type as HarmfulCategory] = {
        input: asStrength(filter.inputStrength),
        output: asStrength(filter.outputStrength),
      };
    }
  }
  const grounding = guardrail.contextualGrounding;
  const reasoning = guardrail.automatedReasoning;
  const { guardrailProfileId, ...tiers } = guardrail.tiers;
  return {
    ...defaults,
    name: guardrail.name,
    description: guardrail.description ?? '',
    blockedInputMessaging: guardrail.blockedInputMessaging,
    sameMessageForResponses: guardrail.blockedInputMessaging === guardrail.blockedOutputsMessaging,
    blockedOutputsMessaging: guardrail.blockedOutputsMessaging,
    crossRegionEnabled: guardrailProfileId !== null,
    guardrailProfileId: guardrailProfileId ?? DEFAULT_GUARDRAIL_PROFILE,
    kmsKey: { usesCustomKey: guardrail.kmsKeyArn !== null, kmsKeyArn: guardrail.kmsKeyArn ?? '' },
    harmfulCategoriesEnabled: harmful.length > 0,
    harmfulCategories,
    promptAttackEnabled: promptAttack !== undefined,
    promptAttackStrength: promptAttack ? asStrength(promptAttack.inputStrength) : DEFAULT_STRENGTH,
    storedFilterTypes: guardrail.contentFilters.map((filter) => filter.type),
    limitedChecks: guardrail.limitedChecks,
    deniedTopics: guardrail.deniedTopics.map((topic) => ({ ...topic, storedName: topic.name })),
    profanityFilter: guardrail.profanityFilter,
    words: [...guardrail.words],
    piiEntities: guardrail.piiEntities.map((entity) => ({
      type: entity.type,
      action: asSensitiveAction(entity.action),
    })),
    regexes: guardrail.regexes.map((regex) => ({
      storedName: regex.name,
      name: regex.name,
      pattern: regex.pattern,
      action: asSensitiveAction(regex.action),
      description: regex.description ?? '',
    })),
    groundingEnabled: (grounding?.groundingThreshold ?? null) !== null,
    groundingThreshold: thresholdText(grounding?.groundingThreshold),
    relevanceEnabled: (grounding?.relevanceThreshold ?? null) !== null,
    relevanceThreshold: thresholdText(grounding?.relevanceThreshold),
    automatedReasoningEnabled: reasoning !== null,
    reasoningPolicies: (reasoning?.policyArns ?? []).map((arn) => ({
      policyId: parsePolicyArn(arn).policyId,
      versionArn: arn,
    })),
    confidenceThreshold:
      reasoning?.confidenceThreshold === null || reasoning?.confidenceThreshold === undefined
        ? ''
        : String(reasoning.confidenceThreshold),
    tiers,
  };
}

function contentFiltersOf(values: GuardrailFormValues): GuardrailInput['contentFilters'] {
  const filters: NonNullable<GuardrailInput['contentFilters']> = [];
  const isStored = (type: ContentFilterType) => values.storedFilterTypes.includes(type);
  if (values.harmfulCategoriesEnabled) {
    for (const category of HARMFUL_CATEGORIES) {
      const { input, output } = values.harmfulCategories[category];
      if (input !== 'NONE' || output !== 'NONE' || isStored(category)) {
        filters.push({ type: category, inputStrength: input, outputStrength: output });
      }
    }
  }
  if (
    values.promptAttackEnabled &&
    (values.promptAttackStrength !== 'NONE' || isStored('PROMPT_ATTACK'))
  ) {
    filters.push({
      type: 'PROMPT_ATTACK' satisfies ContentFilterType,
      inputStrength: values.promptAttackStrength,
      // Prompt attacks are only checked on prompts; Bedrock requires NONE for responses
      outputStrength: 'NONE',
    });
  }
  return filters;
}

function groundingOf(values: GuardrailFormValues): GuardrailInput['contextualGrounding'] {
  if (!values.groundingEnabled && !values.relevanceEnabled) return undefined;
  return {
    groundingThreshold: values.groundingEnabled ? Number(values.groundingThreshold) : undefined,
    relevanceThreshold: values.relevanceEnabled ? Number(values.relevanceThreshold) : undefined,
  };
}

function reasoningOf(values: GuardrailFormValues): GuardrailInput['automatedReasoning'] {
  const policyArns = values.reasoningPolicies.map((row) => row.versionArn).filter(Boolean);
  if (!values.automatedReasoningEnabled || policyArns.length === 0) return undefined;
  const threshold = values.confidenceThreshold.trim();
  return { policyArns, confidenceThreshold: threshold ? Number(threshold) : undefined };
}

/** The tiers as Bedrock stores them: a policy without entries has none, which is Classic. */
function tiersOf(values: GuardrailFormValues): GuardrailTiers {
  const isConfigured: Record<TieredPolicy, boolean> = {
    contentFilters: (contentFiltersOf(values) ?? []).length > 0,
    deniedTopics: values.deniedTopics.length > 0,
    contextualGrounding: groundingOf(values) !== undefined,
  };
  const tierOf = (policy: TieredPolicy) =>
    isConfigured[policy] ? values.tiers[policy] : CLASSIC_TIERS[policy];
  return {
    guardrailProfileId: values.crossRegionEnabled ? values.guardrailProfileId : null,
    contentFilters: tierOf('contentFilters'),
    deniedTopics: tierOf('deniedTopics'),
    contextualGrounding: tierOf('contextualGrounding'),
  };
}

/** The body of a new guardrail. Every policy is sent, empty or not. */
export function toGuardrailInput(
  values: GuardrailFormValues,
  includeTags: boolean,
): GuardrailInput {
  const tags = toTagMap(values.tags);
  return {
    name: values.name.trim(),
    description: values.description.trim() || undefined,
    blockedInputMessaging: values.blockedInputMessaging,
    blockedOutputsMessaging: values.sameMessageForResponses
      ? values.blockedInputMessaging
      : values.blockedOutputsMessaging,
    contentFilters: contentFiltersOf(values),
    deniedTopics: values.deniedTopics.map((topic) => ({
      name: topic.name,
      definition: topic.definition,
      examples: topic.examples,
    })),
    words: values.words.map((word) => word.trim()).filter(Boolean),
    profanityFilter: values.profanityFilter,
    piiEntities: values.piiEntities
      .filter((entity) => entity.type !== '')
      .map((entity) => ({ type: entity.type, action: entity.action })),
    regexes: values.regexes.map((regex) => ({
      name: regex.name.trim(),
      pattern: regex.pattern,
      action: regex.action,
      description: regex.description.trim() || undefined,
    })),
    contextualGrounding: groundingOf(values),
    automatedReasoning: reasoningOf(values),
    tiers: tiersOf(values),
    kmsKeyArn: toKmsKeyArn(values.kmsKey),
    tags: includeTags && Object.keys(tags).length > 0 ? tags : undefined,
  };
}

/** The name to send. A stored one goes back as it is, even with a space at its end. */
function renamedFrom(row: StoredEntry & { name: string }): StoredEntry & { name: string } {
  if (row.name === row.storedName) return { name: row.name };
  return {
    name: row.name.trim(),
    ...(row.storedName === undefined ? {} : { storedName: row.storedName }),
  };
}

type GuardrailUpdate = Omit<GuardrailChanges, 'loaded'>;

/** Everything the edit form holds, in the shape of the update. */
function toUpdate(values: GuardrailFormValues): GuardrailUpdate & { tiers: GuardrailTiers } {
  const input = toGuardrailInput(values, false);
  return {
    name: input.name,
    description: input.description ?? '',
    blockedInputMessaging: input.blockedInputMessaging,
    blockedOutputsMessaging: input.blockedOutputsMessaging,
    contentFilters: input.contentFilters,
    deniedTopics: values.deniedTopics.map((topic) => ({
      definition: topic.definition,
      examples: topic.examples,
      ...renamedFrom(topic),
    })),
    words: input.words,
    profanityFilter: input.profanityFilter,
    piiEntities: input.piiEntities,
    regexes: values.regexes.map((regex) => ({
      pattern: regex.pattern,
      action: regex.action,
      description: regex.description.trim() || undefined,
      ...renamedFrom(regex),
    })),
    contextualGrounding: input.contextualGrounding ?? null,
    automatedReasoning: input.automatedReasoning ?? null,
    tiers: tiersOf(values),
    kmsKeyArn: input.kmsKeyArn ?? null,
  };
}

/**
 * What the user changed since the form was opened with `initialValues`. A policy and its tier
 * make sense only together, so a change of one sends the other with it.
 */
export function changedGuardrailFields(
  initialValues: GuardrailFormValues,
  values: GuardrailFormValues,
): GuardrailUpdate {
  const opened = toUpdate(initialValues);
  const next = toUpdate(values);
  const changes = changedFields(opened, next);
  const policies = TIERED_POLICIES.filter(
    (policy) => policy in changes || next.tiers[policy] !== opened.tiers[policy],
  );
  if (policies.length === 0) return changes;
  return {
    ...changes,
    tiers: next.tiers,
    ...Object.fromEntries(policies.map((policy) => [policy, next[policy]])),
  };
}

const PART_NAMES: ReadonlyArray<keyof GuardrailParts> = [
  'contentFilters',
  'deniedTopics',
  'words',
  'piiEntities',
  'regexes',
  'contextualGrounding',
  'automatedReasoning',
  'tiers',
  'kmsKeyArn',
];

/** The stored state of the parts that a save replaces, for the API to compare. */
export function loadedParts(
  guardrail: Guardrail,
  changes: GuardrailChanges,
): Partial<GuardrailParts> {
  return Object.fromEntries(
    PART_NAMES.filter((name) => changes[name] !== undefined).map((name) => [name, guardrail[name]]),
  );
}

/** The parts that a save replaces and that somebody else changed since the form was opened. */
export function partsChangedElsewhere(
  opened: Guardrail,
  stored: Guardrail,
  changes: GuardrailChanges,
): Array<keyof GuardrailParts> {
  const changedElsewhere = changedFields(
    loadedParts(opened, changes),
    loadedParts(stored, changes),
  );
  return PART_NAMES.filter((name) => name in changedElsewhere);
}

/** What the guardrail's policies will be, for the review step. */
export function previewPolicies(values: GuardrailFormValues): GuardrailPolicies {
  const input = toGuardrailInput(values, false);
  const grounding = input.contextualGrounding;
  const reasoning = input.automatedReasoning;
  return {
    contentFilters: input.contentFilters ?? [],
    deniedTopics: (input.deniedTopics ?? []).map((topic) => ({
      ...topic,
      examples: topic.examples ?? [],
    })),
    words: input.words ?? [],
    profanityFilter: input.profanityFilter ?? false,
    piiEntities: input.piiEntities ?? [],
    regexes: (input.regexes ?? []).map((regex) => ({
      ...regex,
      description: regex.description ?? null,
    })),
    contextualGrounding: grounding
      ? {
          groundingThreshold: grounding.groundingThreshold ?? null,
          relevanceThreshold: grounding.relevanceThreshold ?? null,
        }
      : null,
    automatedReasoning: reasoning
      ? {
          policyArns: reasoning.policyArns,
          confidenceThreshold: reasoning.confidenceThreshold ?? null,
        }
      : null,
    tiers: tiersOf(values),
    limitedChecks: renameLimits(
      renameLimits(values.limitedChecks, 'deniedTopics', values.deniedTopics),
      'regexes',
      values.regexes,
    ),
  };
}

function messageError(message: string): string | undefined {
  if (!message.trim()) return 'Enter a message.';
  if (message.length > MAX_MESSAGE_LENGTH) return 'The message can have up to 500 characters.';
  return undefined;
}

/**
 * The validators take the values that the edit form was opened with. What is stored passes as long
 * as the user leaves it alone, also when the form would refuse it as new input.
 */
function isStoredValue(
  field: keyof GuardrailFormValues,
  values: GuardrailFormValues,
  opened: GuardrailFormValues | undefined,
): boolean {
  return opened !== undefined && values[field] === opened[field];
}

function isSameValue(first: unknown, second: unknown): boolean {
  return JSON.stringify(first) === JSON.stringify(second);
}

/** Whether the opened form holds this row, for as many equal rows as there are up to this one. */
function isStoredRow<Row>(
  rows: readonly Row[],
  index: number,
  openedRows: readonly Row[] | undefined,
): boolean {
  if (!openedRows) return false;
  const count = (items: readonly Row[]) =>
    items.filter((item) => isSameValue(item, rows[index])).length;
  return count(rows.slice(0, index + 1)) <= count(openedRows);
}

export function validateDetails(
  values: GuardrailFormValues,
  opened?: GuardrailFormValues,
): DetailsErrors {
  const name = values.name.trim();
  let nameError: string | undefined;
  if (!name) nameError = 'Enter a name.';
  else if (name.length > MAX_NAME_LENGTH) nameError = 'The name can have up to 50 characters.';
  else if (!NAME_PATTERN.test(name)) {
    nameError = 'Valid characters are a-z, A-Z, 0-9, _ (underscore) and - (hyphen).';
  }
  const isStored = (field: keyof GuardrailFormValues) => isStoredValue(field, values, opened);
  return {
    name: isStored('name') ? undefined : nameError,
    description:
      values.description.length > MAX_DESCRIPTION_LENGTH && !isStored('description')
        ? 'The description can have up to 200 characters.'
        : undefined,
    blockedInputMessaging: isStored('blockedInputMessaging')
      ? undefined
      : messageError(values.blockedInputMessaging),
    blockedOutputsMessaging:
      values.sameMessageForResponses || isStored('blockedOutputsMessaging')
        ? undefined
        : messageError(values.blockedOutputsMessaging),
    kmsKeyArn: isSameValue(values.kmsKey, opened?.kmsKey)
      ? undefined
      : validateKmsKeyDraft(values.kmsKey),
    tags: validateBedrockTags(values.tags),
  };
}

function definitionLengthError(topicName: string, tier: GuardrailTier): string {
  const subject = topicName ? `The definition of ${topicName}` : 'The definition';
  return tier === 'STANDARD'
    ? `${subject} can have up to 200 characters in the emulator. AWS takes up to 1,000 in the Standard tier.`
    : `${subject} can have up to 200 characters.`;
}

/** Why the tier of a policy cannot be saved. */
export function validateTier(
  policy: TieredPolicy,
  values: GuardrailFormValues,
  opened?: GuardrailFormValues,
): string | undefined {
  const tiers = tiersOf(values);
  const openedTiers = opened && tiersOf(opened);
  if (lacksProfile(tiers, policy) && !(openedTiers && lacksProfile(openedTiers, policy))) {
    return 'The Standard tier requires Cross-Region inference. Enable it in step 1, or choose Classic.';
  }
  if (policy !== 'deniedTopics') return undefined;
  // What was too long for the stored tier already can stay
  const openedTopics = openedTiers?.deniedTopics === tiers.deniedTopics ? opened?.deniedTopics : [];
  const tooLong = values.deniedTopics.find(
    ({ definition }) =>
      definition.length > MAX_DEFINITION_LENGTH &&
      !openedTopics?.some((topic) => topic.definition === definition),
  );
  return tooLong && definitionLengthError(tooLong.name, tiers.deniedTopics);
}

/** `stored` is the topic before the edit: what the user does not change in it can stay. */
export function validateTopic(
  topic: DeniedTopic,
  otherNames: readonly string[],
  stored?: DeniedTopic | null,
  tier: GuardrailTier = 'CLASSIC',
): TopicErrors {
  const name = topic.name.trim();
  let nameError: string | undefined;
  if (!name) nameError = 'Enter a name.';
  else if (name.length > MAX_TOPIC_NAME_LENGTH)
    nameError = 'The name can have up to 100 characters.';
  else if (!TOPIC_NAME_PATTERN.test(name)) {
    nameError =
      'Valid characters are a-z, A-Z, 0-9, space, _ (underscore), - (hyphen), !, ? and . (period).';
  } else if (otherNames.includes(name)) nameError = 'Another denied topic has this name.';
  let definitionError: string | undefined;
  if (!topic.definition.trim()) definitionError = 'Enter a definition.';
  else if (topic.definition.length > MAX_DEFINITION_LENGTH) {
    definitionError = definitionLengthError(name, tier);
  }
  const examplesError =
    topic.examples.length > MAX_TOPIC_EXAMPLES ||
    topic.examples.some((example) => example.length > MAX_TOPIC_EXAMPLE_LENGTH)
      ? 'Add up to 5 phrases of up to 100 characters each.'
      : undefined;
  return {
    name: topic.name === stored?.name ? undefined : nameError,
    definition: topic.definition === stored?.definition ? undefined : definitionError,
    examples: isSameValue(topic.examples, stored?.examples) ? undefined : examplesError,
  };
}

/** One sample phrase per line; blank lines are dropped. */
export function parseExamples(text: string): string[] {
  return text
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);
}

export function validateWords(
  values: GuardrailFormValues,
  opened?: GuardrailFormValues,
): Array<string | null> {
  return values.words.map((word, index) => {
    if (isStoredRow(values.words, index, opened?.words)) return null;
    const text = word.trim();
    if (!text) return 'Enter a word or phrase.';
    if (text.length > MAX_WORD_LENGTH) return 'A word or phrase can have up to 100 characters.';
    const isRepeated = values.words.some(
      (other, otherIndex) => otherIndex < index && other.trim() === text,
    );
    return isRepeated ? 'This word or phrase is already in the list.' : null;
  });
}

export function validateSensitiveInformation(
  values: GuardrailFormValues,
  opened?: GuardrailFormValues,
): SensitiveInformationErrors {
  return {
    piiEntities: values.piiEntities.map((entity, index) => {
      if (isStoredRow(values.piiEntities, index, opened?.piiEntities)) return null;
      if (!entity.type) return 'Choose a PII type.';
      const isRepeated = values.piiEntities.some(
        (other, otherIndex) => otherIndex < index && other.type === entity.type,
      );
      return isRepeated ? 'This PII type is already in the list.' : null;
    }),
    regexes: values.regexes.map((regex, index) =>
      isStoredRow(values.regexes, index, opened?.regexes) ? {} : regexErrors(regex),
    ),
  };
}

function regexErrors(regex: RegexRow): RegexErrors {
  let nameError: string | undefined;
  if (!regex.name.trim()) nameError = 'Enter a name.';
  else if (regex.name.length > MAX_REGEX_NAME_LENGTH) {
    nameError = 'The name can have up to 100 characters.';
  }
  let patternError: string | undefined;
  if (!regex.pattern) patternError = 'Enter a regex pattern.';
  else if (regex.pattern.length > MAX_REGEX_PATTERN_LENGTH) {
    patternError = 'The pattern can have up to 500 characters.';
  }
  return {
    name: nameError,
    pattern: patternError,
    description:
      regex.description.length > MAX_REGEX_DESCRIPTION_LENGTH
        ? 'The description can have up to 1000 characters.'
        : undefined,
  };
}

function thresholdError(text: string, max: number): string | undefined {
  const value = Number(text);
  if (text.trim() === '' || Number.isNaN(value) || value < 0 || value > max) {
    return `Enter a value between 0 and ${max}.`;
  }
  return undefined;
}

export function validateGrounding(
  values: GuardrailFormValues,
  opened?: GuardrailFormValues,
): GroundingErrors {
  const isStored = (field: keyof GuardrailFormValues) => isStoredValue(field, values, opened);
  const isGroundingStored = opened?.groundingEnabled && isStored('groundingThreshold');
  const isRelevanceStored = opened?.relevanceEnabled && isStored('relevanceThreshold');
  return {
    groundingThreshold:
      values.groundingEnabled && !isGroundingStored
        ? thresholdError(values.groundingThreshold, MAX_GROUNDING_THRESHOLD)
        : undefined,
    relevanceThreshold:
      values.relevanceEnabled && !isRelevanceStored
        ? thresholdError(values.relevanceThreshold, MAX_GROUNDING_THRESHOLD)
        : undefined,
  };
}

export function validateReasoning(values: GuardrailFormValues): ReasoningErrors {
  if (!values.automatedReasoningEnabled) return { rows: [] };
  const rows = values.reasoningPolicies.map((row, index) => ({
    policy: row.policyId ? undefined : 'Choose a policy.',
    version: !row.versionArn
      ? 'Choose a policy version.'
      : values.reasoningPolicies.some(
            (other, otherIndex) => otherIndex < index && other.versionArn === row.versionArn,
          )
        ? 'This policy version is already in the list.'
        : undefined,
  }));
  return {
    policies: values.reasoningPolicies.length === 0 ? 'Add a policy.' : undefined,
    rows,
    confidenceThreshold: values.confidenceThreshold.trim()
      ? thresholdError(values.confidenceThreshold, MAX_CONFIDENCE_THRESHOLD)
      : undefined,
  };
}

function hasError(errors: object): boolean {
  return Object.values(errors).some((value) => {
    if (Array.isArray(value)) {
      return value.some((item) =>
        typeof item === 'object' && item !== null ? hasError(item) : Boolean(item),
      );
    }
    return Boolean(value);
  });
}

/** Whether the step's fields can be left as they are. */
export function isStepValid(
  step: number,
  values: GuardrailFormValues,
  opened?: GuardrailFormValues,
): boolean {
  switch (step) {
    case GUARDRAIL_STEP.details:
      return !hasError(validateDetails(values, opened));
    case GUARDRAIL_STEP.contentFilters:
      return !validateTier('contentFilters', values, opened);
    case GUARDRAIL_STEP.deniedTopics:
      return !validateTier('deniedTopics', values, opened);
    case GUARDRAIL_STEP.wordFilters:
      return !validateWords(values, opened).some(Boolean);
    case GUARDRAIL_STEP.sensitiveInformation:
      return !hasError(validateSensitiveInformation(values, opened));
    case GUARDRAIL_STEP.contextualGrounding:
      return (
        !hasError(validateGrounding(values, opened)) &&
        !validateTier('contextualGrounding', values, opened)
      );
    case GUARDRAIL_STEP.automatedReasoning:
      return !hasError(validateReasoning(values));
    default:
      return true;
  }
}
