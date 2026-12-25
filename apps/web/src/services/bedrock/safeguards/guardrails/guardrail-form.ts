import { changedFields } from '../../../../utils/changed-fields';
import { toTagMap, validateTags, type TagDraft } from '../../../../utils/tags';
import { HARMFUL_CATEGORIES, parsePolicyArn } from '../safeguards-format';
import type {
  ContentFilterType,
  DeniedTopic,
  FilterStrength,
  Guardrail,
  GuardrailChanges,
  GuardrailInput,
  GuardrailLists,
  GuardrailPolicies,
  HarmfulCategory,
  SensitiveAction,
} from '../safeguards-types';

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
export const MAX_TOPIC_DEFINITION_LENGTH = 200;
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
  tags: TagDraft[];
  harmfulCategoriesEnabled: boolean;
  harmfulCategories: Record<HarmfulCategory, CategoryStrengths>;
  promptAttackEnabled: boolean;
  promptAttackStrength: FilterStrength;
  /** The filters that the draft holds. One of these stays when its strengths are None. */
  storedFilterTypes: readonly string[];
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
}

export interface DetailsErrors {
  name?: string;
  description?: string;
  blockedInputMessaging?: string;
  blockedOutputsMessaging?: string;
  tags: Array<string | null>;
}

export interface SensitiveInformationErrors {
  piiEntities: Array<string | null>;
  regexes: Array<{ name?: string; pattern?: string; description?: string }>;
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
    tags: [],
    harmfulCategoriesEnabled: false,
    harmfulCategories: allCategories(DEFAULT_STRENGTH),
    promptAttackEnabled: false,
    promptAttackStrength: DEFAULT_STRENGTH,
    storedFilterTypes: [],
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
  return {
    ...defaults,
    name: guardrail.name,
    description: guardrail.description ?? '',
    blockedInputMessaging: guardrail.blockedInputMessaging,
    sameMessageForResponses: guardrail.blockedInputMessaging === guardrail.blockedOutputsMessaging,
    blockedOutputsMessaging: guardrail.blockedOutputsMessaging,
    harmfulCategoriesEnabled: harmful.length > 0,
    harmfulCategories,
    promptAttackEnabled: promptAttack !== undefined,
    promptAttackStrength: promptAttack ? asStrength(promptAttack.inputStrength) : DEFAULT_STRENGTH,
    storedFilterTypes: guardrail.contentFilters.map((filter) => filter.type),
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

/** Everything the edit form holds, in the shape of the update. */
function toUpdate(values: GuardrailFormValues): Omit<GuardrailChanges, 'loaded'> {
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
  };
}

/** What the user changed since the form was opened with `initialValues`. */
export function changedGuardrailFields(
  initialValues: GuardrailFormValues,
  values: GuardrailFormValues,
): Omit<GuardrailChanges, 'loaded'> {
  return changedFields(toUpdate(initialValues), toUpdate(values));
}

const LIST_NAMES: ReadonlyArray<keyof GuardrailLists> = [
  'contentFilters',
  'deniedTopics',
  'words',
  'piiEntities',
  'regexes',
  'contextualGrounding',
  'automatedReasoning',
];

/** The stored state of the lists that a save replaces, for the API to compare. */
export function loadedLists(
  guardrail: Guardrail,
  changes: GuardrailChanges,
): Partial<GuardrailLists> {
  return Object.fromEntries(
    LIST_NAMES.filter((name) => changes[name] !== undefined).map((name) => [name, guardrail[name]]),
  );
}

/** The lists that a save replaces and that somebody else changed since the form was opened. */
export function listsChangedElsewhere(
  opened: Guardrail,
  stored: Guardrail,
  changes: GuardrailChanges,
): Array<keyof GuardrailLists> {
  const changedElsewhere = changedFields(
    loadedLists(opened, changes),
    loadedLists(stored, changes),
  );
  return LIST_NAMES.filter((name) => name in changedElsewhere);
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
  };
}

function messageError(message: string): string | undefined {
  if (!message.trim()) return 'Enter a message.';
  if (message.length > MAX_MESSAGE_LENGTH) return 'The message can have up to 500 characters.';
  return undefined;
}

export function validateDetails(values: GuardrailFormValues): DetailsErrors {
  const name = values.name.trim();
  let nameError: string | undefined;
  if (!name) nameError = 'Enter a name.';
  else if (name.length > MAX_NAME_LENGTH) nameError = 'The name can have up to 50 characters.';
  else if (!NAME_PATTERN.test(name)) {
    nameError = 'Valid characters are a-z, A-Z, 0-9, _ (underscore) and - (hyphen).';
  }
  return {
    name: nameError,
    description:
      values.description.length > MAX_DESCRIPTION_LENGTH
        ? 'The description can have up to 200 characters.'
        : undefined,
    blockedInputMessaging: messageError(values.blockedInputMessaging),
    blockedOutputsMessaging: values.sameMessageForResponses
      ? undefined
      : messageError(values.blockedOutputsMessaging),
    tags: validateTags(values.tags),
  };
}

/**
 * `storedDefinition` is the definition the topic had: a guardrail in the Standard tier takes longer
 * ones than the form does, and such a definition can stay.
 */
export function validateTopic(
  topic: DeniedTopic,
  otherNames: readonly string[],
  storedDefinition?: string,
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
  else if (
    topic.definition.length > MAX_TOPIC_DEFINITION_LENGTH &&
    topic.definition !== storedDefinition
  ) {
    definitionError = 'The definition can have up to 200 characters.';
  }
  const examplesError =
    topic.examples.length > MAX_TOPIC_EXAMPLES ||
    topic.examples.some((example) => example.length > MAX_TOPIC_EXAMPLE_LENGTH)
      ? 'Add up to 5 phrases of up to 100 characters each.'
      : undefined;
  return { name: nameError, definition: definitionError, examples: examplesError };
}

/** One sample phrase per line; blank lines are dropped. */
export function parseExamples(text: string): string[] {
  return text
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);
}

export function validateWords(values: GuardrailFormValues): Array<string | null> {
  return values.words.map((word, index) => {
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
): SensitiveInformationErrors {
  return {
    piiEntities: values.piiEntities.map((entity, index) => {
      if (!entity.type) return 'Choose a PII type.';
      const isRepeated = values.piiEntities.some(
        (other, otherIndex) => otherIndex < index && other.type === entity.type,
      );
      return isRepeated ? 'This PII type is already in the list.' : null;
    }),
    regexes: values.regexes.map((regex) => ({
      name: !regex.name.trim()
        ? 'Enter a name.'
        : regex.name.length > MAX_REGEX_NAME_LENGTH
          ? 'The name can have up to 100 characters.'
          : undefined,
      pattern: !regex.pattern
        ? 'Enter a regex pattern.'
        : regex.pattern.length > MAX_REGEX_PATTERN_LENGTH
          ? 'The pattern can have up to 500 characters.'
          : undefined,
      description:
        regex.description.length > MAX_REGEX_DESCRIPTION_LENGTH
          ? 'The description can have up to 1000 characters.'
          : undefined,
    })),
  };
}

function thresholdError(text: string, max: number): string | undefined {
  const value = Number(text);
  if (text.trim() === '' || Number.isNaN(value) || value < 0 || value > max) {
    return `Enter a value between 0 and ${max}.`;
  }
  return undefined;
}

export function validateGrounding(values: GuardrailFormValues): GroundingErrors {
  return {
    groundingThreshold: values.groundingEnabled
      ? thresholdError(values.groundingThreshold, MAX_GROUNDING_THRESHOLD)
      : undefined,
    relevanceThreshold: values.relevanceEnabled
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

/** The values that each step with a check edits. */
const STEP_VALUES: Partial<Record<number, ReadonlyArray<keyof GuardrailFormValues>>> = {
  [GUARDRAIL_STEP.details]: [
    'name',
    'description',
    'blockedInputMessaging',
    'sameMessageForResponses',
    'blockedOutputsMessaging',
    'tags',
  ],
  [GUARDRAIL_STEP.wordFilters]: ['words'],
  [GUARDRAIL_STEP.sensitiveInformation]: ['piiEntities', 'regexes'],
  [GUARDRAIL_STEP.contextualGrounding]: [
    'groundingEnabled',
    'groundingThreshold',
    'relevanceEnabled',
    'relevanceThreshold',
  ],
  [GUARDRAIL_STEP.automatedReasoning]: [
    'automatedReasoningEnabled',
    'reasoningPolicies',
    'confidenceThreshold',
  ],
};

/**
 * Whether the user changed a step. The edit form does not check the other ones: a value that was
 * stored elsewhere and that the form would refuse must not block a change in another step.
 */
export function isStepChanged(
  step: number,
  initialValues: GuardrailFormValues,
  values: GuardrailFormValues,
): boolean {
  const changes = changedFields(initialValues, values);
  return (STEP_VALUES[step] ?? []).some((field) => field in changes);
}

/** Whether the step's fields can be left as they are. */
export function isStepValid(step: number, values: GuardrailFormValues): boolean {
  switch (step) {
    case GUARDRAIL_STEP.details:
      return !hasError(validateDetails(values));
    case GUARDRAIL_STEP.wordFilters:
      return !validateWords(values).some(Boolean);
    case GUARDRAIL_STEP.sensitiveInformation:
      return !hasError(validateSensitiveInformation(values));
    case GUARDRAIL_STEP.contextualGrounding:
      return !hasError(validateGrounding(values));
    case GUARDRAIL_STEP.automatedReasoning:
      return !hasError(validateReasoning(values));
    default:
      return true;
  }
}
