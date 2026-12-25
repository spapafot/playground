import {
  CreateGuardrailCommand,
  type CreateGuardrailCommandInput,
  CreateGuardrailVersionCommand,
  DeleteGuardrailCommand,
  GetGuardrailCommand,
  type GetGuardrailResponse,
  type GuardrailContentFiltersTierName,
  type GuardrailContentFilterType,
  type GuardrailFilterStrength,
  type GuardrailPiiEntityType,
  type GuardrailSensitiveInformationAction,
  type GuardrailSummary,
  ListGuardrailsCommand,
  UpdateGuardrailCommand,
} from '@aws-sdk/client-bedrock';
import {
  ApplyGuardrailCommand,
  type ApplyGuardrailResponse,
  type GuardrailAssessment,
  type GuardrailContentBlock,
} from '@aws-sdk/client-bedrock-runtime';
import type { BedrockContext } from '../bedrock-context.js';
import {
  getResourceTags,
  type SaveTagsInput,
  saveResourceTags,
  type TagMap,
  toBedrockTags,
} from '../shared/bedrock-tags.js';
import { type LimitedCheckDto, toLimitedCheckDtos } from './guardrail-limits.js';
import {
  assertLoadedParts,
  type GuardrailUpdateInput,
  toUpdateGuardrailInput,
} from './guardrail-update.js';
import { textOrNull, toIsoString } from './safeguards-format.js';

export const DRAFT_VERSION = 'DRAFT';

export interface GuardrailSummaryDto {
  id: string;
  arn: string;
  name: string;
  description: string | null;
  status: string;
  /** DRAFT for the working draft, "1", "2", ... for versions. */
  version: string;
  createdAt: string | null;
  updatedAt: string | null;
}

export interface ContentFilterDto {
  type: string;
  inputStrength: string;
  outputStrength: string;
}

export interface DeniedTopicDto {
  name: string;
  definition: string;
  examples: string[];
}

export interface PiiEntityDto {
  type: string;
  /** BLOCK, ANONYMIZE (the console's "Mask") or NONE. */
  action: string;
}

export interface RegexDto {
  name: string;
  pattern: string;
  action: string;
  description: string | null;
}

export interface ContextualGroundingDto {
  groundingThreshold: number | null;
  relevanceThreshold: number | null;
}

export interface AutomatedReasoningCheckDto {
  /** Policy or policy version ARNs. */
  policyArns: string[];
  confidenceThreshold: number | null;
}

/** The safeguard tier of a policy, CLASSIC unless Bedrock stores another one. */
export type TierName = GuardrailContentFiltersTierName;

/** The tiers with the guardrail profile (Cross-Region inference) that the Standard tier needs. */
export interface GuardrailTiersDto {
  guardrailProfileId: string | null;
  contentFilters: string;
  deniedTopics: string;
  contextualGrounding: string;
}

export interface GuardrailDto extends GuardrailSummaryDto {
  blockedInputMessaging: string;
  blockedOutputsMessaging: string;
  contentFilters: ContentFilterDto[];
  deniedTopics: DeniedTopicDto[];
  words: string[];
  profanityFilter: boolean;
  piiEntities: PiiEntityDto[];
  regexes: RegexDto[];
  contextualGrounding: ContextualGroundingDto | null;
  automatedReasoning: AutomatedReasoningCheckDto | null;
  tiers: GuardrailTiersDto;
  kmsKeyArn: string | null;
  limitedChecks: LimitedCheckDto[];
  statusReasons: string[];
  failureRecommendations: string[];
}

export interface GuardrailConfigInput {
  name: string;
  description?: string;
  blockedInputMessaging: string;
  blockedOutputsMessaging: string;
  contentFilters?: Array<{
    type: GuardrailContentFilterType;
    inputStrength: GuardrailFilterStrength;
    outputStrength: GuardrailFilterStrength;
  }>;
  deniedTopics?: Array<{ name: string; definition: string; examples?: string[] }>;
  words?: string[];
  profanityFilter?: boolean;
  piiEntities?: Array<{
    type: GuardrailPiiEntityType;
    action: GuardrailSensitiveInformationAction;
  }>;
  regexes?: Array<{
    name: string;
    pattern: string;
    action: GuardrailSensitiveInformationAction;
    description?: string;
  }>;
  contextualGrounding?: { groundingThreshold?: number; relevanceThreshold?: number };
  automatedReasoning?: { policyArns: string[]; confidenceThreshold?: number };
  tiers?: {
    guardrailProfileId: string | null;
    contentFilters: TierName;
    deniedTopics: TierName;
    contextualGrounding: TierName;
  };
  kmsKeyArn?: string;
}

export interface CreateGuardrailInput extends GuardrailConfigInput {
  tags?: Record<string, string>;
}

export interface ApplyGuardrailInput {
  source: 'INPUT' | 'OUTPUT';
  /** DRAFT or a version number. */
  version: string;
  text: string;
  /** Both are required by a guardrail with a contextual grounding check. */
  groundingSource?: string;
  query?: string;
}

export type GuardrailFindingPolicy =
  | 'CONTENT'
  | 'TOPIC'
  | 'WORD'
  | 'SENSITIVE_INFORMATION'
  | 'CONTEXTUAL_GROUNDING'
  | 'AUTOMATED_REASONING';

/** One assessment line: what a policy found in the tested text. */
export interface GuardrailFindingDto {
  policy: GuardrailFindingPolicy;
  /** The filter category, PII type, topic type, CUSTOM_WORD, PROFANITY, REGEX or GROUNDING. */
  type: string;
  /** The topic or regex name, when the policy names one. */
  name: string | null;
  /** The text that matched. */
  match: string | null;
  /** BLOCKED, ANONYMIZED or NONE. */
  action: string;
  detected: boolean | null;
  confidence: string | null;
  filterStrength: string | null;
  score: number | null;
  threshold: number | null;
}

export interface ApplyGuardrailResultDto {
  /** NONE or GUARDRAIL_INTERVENED. */
  action: string;
  actionReason: string | null;
  /** The blocked message, or the text with masked values, when the guardrail intervened. */
  outputs: string[];
  findings: GuardrailFindingDto[];
}

type GuardrailPolicyConfig = Pick<
  CreateGuardrailCommandInput,
  | 'contentPolicyConfig'
  | 'topicPolicyConfig'
  | 'wordPolicyConfig'
  | 'sensitiveInformationPolicyConfig'
  | 'contextualGroundingPolicyConfig'
  | 'automatedReasoningPolicyConfig'
  | 'crossRegionConfig'
>;

export function toGuardrailSummaryDto(summary: GuardrailSummary): GuardrailSummaryDto {
  return {
    id: summary.id ?? '',
    arn: summary.arn ?? '',
    name: summary.name ?? '',
    description: textOrNull(summary.description),
    status: summary.status ?? '',
    version: summary.version ?? DRAFT_VERSION,
    createdAt: toIsoString(summary.createdAt),
    updatedAt: toIsoString(summary.updatedAt),
  };
}

function toContextualGroundingDto(
  policy: GetGuardrailResponse['contextualGroundingPolicy'],
): ContextualGroundingDto | null {
  const filters = policy?.filters ?? [];
  if (filters.length === 0) return null;
  const thresholdOf = (type: string) =>
    filters.find((filter) => filter.type === type)?.threshold ?? null;
  return {
    groundingThreshold: thresholdOf('GROUNDING'),
    relevanceThreshold: thresholdOf('RELEVANCE'),
  };
}

function toTiersDto(guardrail: GetGuardrailResponse): GuardrailTiersDto {
  const tierOf = (policy: { tier?: { tierName: string | undefined } } | undefined) =>
    policy?.tier?.tierName ?? 'CLASSIC';
  return {
    guardrailProfileId: guardrail.crossRegionDetails?.guardrailProfileId ?? null,
    contentFilters: tierOf(guardrail.contentPolicy),
    deniedTopics: tierOf(guardrail.topicPolicy),
    contextualGrounding: tierOf(guardrail.contextualGroundingPolicy),
  };
}

export function toGuardrailDto(guardrail: GetGuardrailResponse): GuardrailDto {
  const reasoning = guardrail.automatedReasoningPolicy;
  return {
    id: guardrail.guardrailId ?? '',
    arn: guardrail.guardrailArn ?? '',
    name: guardrail.name ?? '',
    description: textOrNull(guardrail.description),
    status: guardrail.status ?? '',
    version: guardrail.version ?? DRAFT_VERSION,
    createdAt: toIsoString(guardrail.createdAt),
    updatedAt: toIsoString(guardrail.updatedAt),
    blockedInputMessaging: guardrail.blockedInputMessaging ?? '',
    blockedOutputsMessaging: guardrail.blockedOutputsMessaging ?? '',
    contentFilters: (guardrail.contentPolicy?.filters ?? []).map((filter) => ({
      type: filter.type ?? '',
      inputStrength: filter.inputStrength ?? 'NONE',
      outputStrength: filter.outputStrength ?? 'NONE',
    })),
    deniedTopics: (guardrail.topicPolicy?.topics ?? []).map((topic) => ({
      name: topic.name ?? '',
      definition: topic.definition ?? '',
      examples: topic.examples ?? [],
    })),
    words: (guardrail.wordPolicy?.words ?? []).map((word) => word.text ?? ''),
    profanityFilter: (guardrail.wordPolicy?.managedWordLists ?? []).some(
      (list) => list.type === 'PROFANITY',
    ),
    piiEntities: (guardrail.sensitiveInformationPolicy?.piiEntities ?? []).map((entity) => ({
      type: entity.type ?? '',
      action: entity.action ?? '',
    })),
    regexes: (guardrail.sensitiveInformationPolicy?.regexes ?? []).map((regex) => ({
      name: regex.name ?? '',
      pattern: regex.pattern ?? '',
      action: regex.action ?? '',
      description: textOrNull(regex.description),
    })),
    contextualGrounding: toContextualGroundingDto(guardrail.contextualGroundingPolicy),
    automatedReasoning:
      reasoning && (reasoning.policies ?? []).length > 0
        ? {
            policyArns: reasoning.policies ?? [],
            confidenceThreshold: reasoning.confidenceThreshold ?? null,
          }
        : null,
    tiers: toTiersDto(guardrail),
    kmsKeyArn: textOrNull(guardrail.kmsKeyArn),
    limitedChecks: toLimitedCheckDtos(guardrail),
    statusReasons: guardrail.statusReasons ?? [],
    failureRecommendations: guardrail.failureRecommendations ?? [],
  };
}

function nonEmpty<Item>(items: Item[] | undefined): Item[] | undefined {
  return items && items.length > 0 ? items : undefined;
}

export function tierConfigOf(tierName: TierName | undefined): { tierName: TierName } | undefined {
  return tierName && { tierName };
}

/** The policy members of CreateGuardrail, with the guardrail profile that their tiers need. */
export function toGuardrailPolicyConfig(input: GuardrailConfigInput): GuardrailPolicyConfig {
  const contentFilters = nonEmpty(input.contentFilters);
  const topics = nonEmpty(input.deniedTopics);
  const words = nonEmpty(input.words);
  const piiEntities = nonEmpty(input.piiEntities);
  const regexes = nonEmpty(input.regexes);
  const grounding = input.contextualGrounding;
  const groundingFilters = nonEmpty([
    ...(grounding?.groundingThreshold === undefined
      ? []
      : [{ type: 'GROUNDING' as const, threshold: grounding.groundingThreshold }]),
    ...(grounding?.relevanceThreshold === undefined
      ? []
      : [{ type: 'RELEVANCE' as const, threshold: grounding.relevanceThreshold }]),
  ]);
  const { automatedReasoning: reasoning, tiers } = input;
  return {
    contentPolicyConfig: contentFilters && {
      filtersConfig: contentFilters,
      tierConfig: tierConfigOf(tiers?.contentFilters),
    },
    topicPolicyConfig: topics && {
      tierConfig: tierConfigOf(tiers?.deniedTopics),
      topicsConfig: topics.map((topic) => ({
        name: topic.name,
        definition: topic.definition,
        examples: nonEmpty(topic.examples),
        type: 'DENY',
      })),
    },
    wordPolicyConfig:
      words || input.profanityFilter
        ? {
            wordsConfig: words?.map((text) => ({ text })),
            managedWordListsConfig: input.profanityFilter ? [{ type: 'PROFANITY' }] : undefined,
          }
        : undefined,
    sensitiveInformationPolicyConfig:
      piiEntities || regexes
        ? {
            piiEntitiesConfig: piiEntities,
            regexesConfig: regexes?.map((regex) => ({
              ...regex,
              description: regex.description || undefined,
            })),
          }
        : undefined,
    contextualGroundingPolicyConfig: groundingFilters && {
      filtersConfig: groundingFilters,
      tierConfig: tierConfigOf(tiers?.contextualGrounding),
    },
    automatedReasoningPolicyConfig:
      reasoning && reasoning.policyArns.length > 0
        ? { policies: reasoning.policyArns, confidenceThreshold: reasoning.confidenceThreshold }
        : undefined,
    crossRegionConfig: tiers?.guardrailProfileId
      ? { guardrailProfileIdentifier: tiers.guardrailProfileId }
      : undefined,
  };
}

/** The working drafts; ListGuardrails without an identifier lists no versions. */
export async function listGuardrails(context: BedrockContext): Promise<GuardrailSummaryDto[]> {
  const guardrails: GuardrailSummaryDto[] = [];
  let nextToken: string | undefined;
  do {
    const response = await context.bedrock().send(new ListGuardrailsCommand({ nextToken }));
    guardrails.push(...(response.guardrails ?? []).map(toGuardrailSummaryDto));
    nextToken = response.nextToken;
  } while (nextToken);
  return guardrails;
}

/** By id or ARN; without a version, the working draft. */
export async function getGuardrail(
  context: BedrockContext,
  identifier: string,
  version?: string,
): Promise<GuardrailDto> {
  const response = await context
    .bedrock()
    .send(new GetGuardrailCommand({ guardrailIdentifier: identifier, guardrailVersion: version }));
  return toGuardrailDto(response);
}

export async function createGuardrail(
  context: BedrockContext,
  input: CreateGuardrailInput,
): Promise<GuardrailDto> {
  const tags = toBedrockTags(input.tags);
  const response = await context.bedrock().send(
    new CreateGuardrailCommand({
      name: input.name,
      description: input.description || undefined,
      blockedInputMessaging: input.blockedInputMessaging,
      blockedOutputsMessaging: input.blockedOutputsMessaging,
      ...toGuardrailPolicyConfig(input),
      kmsKeyId: input.kmsKeyArn,
      tags: nonEmpty(tags),
    }),
  );
  return getGuardrail(context, response.guardrailId ?? '');
}

/** Changes what the input names in the working draft; versions stay as they are. */
export async function updateGuardrail(
  context: BedrockContext,
  identifier: string,
  input: GuardrailUpdateInput,
): Promise<GuardrailDto> {
  const current = await context
    .bedrock()
    .send(new GetGuardrailCommand({ guardrailIdentifier: identifier }));
  assertLoadedParts(toGuardrailDto(current), input);
  await context.bedrock().send(new UpdateGuardrailCommand(toUpdateGuardrailInput(current, input)));
  return getGuardrail(context, identifier);
}

/** Deletes the guardrail with every version. */
export async function deleteGuardrail(context: BedrockContext, identifier: string): Promise<void> {
  await context.bedrock().send(new DeleteGuardrailCommand({ guardrailIdentifier: identifier }));
}

/** The numbered versions, newest first; the working draft is left out. */
export async function listGuardrailVersions(
  context: BedrockContext,
  identifier: string,
): Promise<GuardrailSummaryDto[]> {
  const versions: GuardrailSummaryDto[] = [];
  let nextToken: string | undefined;
  do {
    const response = await context
      .bedrock()
      .send(new ListGuardrailsCommand({ guardrailIdentifier: identifier, nextToken }));
    versions.push(...(response.guardrails ?? []).map(toGuardrailSummaryDto));
    nextToken = response.nextToken;
  } while (nextToken);
  return versions
    .filter((version) => version.version !== DRAFT_VERSION)
    .sort((first, second) => Number(second.version) - Number(first.version));
}

/** A snapshot of the working draft, numbered 1, 2, ... */
export async function createGuardrailVersion(
  context: BedrockContext,
  identifier: string,
  description?: string,
): Promise<GuardrailSummaryDto> {
  const response = await context.bedrock().send(
    new CreateGuardrailVersionCommand({
      guardrailIdentifier: identifier,
      description: description || undefined,
    }),
  );
  const version = await getGuardrail(context, identifier, response.version);
  return {
    id: version.id,
    arn: version.arn,
    name: version.name,
    description: version.description,
    status: version.status,
    version: version.version,
    createdAt: version.createdAt,
    updatedAt: version.updatedAt,
  };
}

export async function deleteGuardrailVersion(
  context: BedrockContext,
  identifier: string,
  version: string,
): Promise<void> {
  await context
    .bedrock()
    .send(
      new DeleteGuardrailCommand({ guardrailIdentifier: identifier, guardrailVersion: version }),
    );
}

/** The tag operations need the ARN; an id is looked up first. */
async function guardrailArn(context: BedrockContext, identifier: string): Promise<string> {
  if (identifier.startsWith('arn:')) return identifier;
  return (await getGuardrail(context, identifier)).arn;
}

export async function getGuardrailTags(
  context: BedrockContext,
  identifier: string,
): Promise<TagMap> {
  return getResourceTags(context.bedrock(), await guardrailArn(context, identifier));
}

export async function setGuardrailTags(
  context: BedrockContext,
  identifier: string,
  input: SaveTagsInput,
): Promise<void> {
  await saveResourceTags(context.bedrock(), await guardrailArn(context, identifier), input);
}

/**
 * The text to test as ApplyGuardrail content. With a grounding source or a query, the blocks
 * carry the qualifiers a contextual grounding check needs.
 */
export function toGuardrailContent(input: ApplyGuardrailInput): GuardrailContentBlock[] {
  if (input.groundingSource === undefined && input.query === undefined) {
    return [{ text: { text: input.text } }];
  }
  return [
    ...(input.groundingSource === undefined
      ? []
      : [{ text: { text: input.groundingSource, qualifiers: ['grounding_source' as const] } }]),
    ...(input.query === undefined
      ? []
      : [{ text: { text: input.query, qualifiers: ['query' as const] } }]),
    { text: { text: input.text, qualifiers: ['guard_content'] } },
  ];
}

function finding(
  policy: GuardrailFindingPolicy,
  values: Partial<Omit<GuardrailFindingDto, 'policy'>>,
): GuardrailFindingDto {
  return {
    policy,
    type: values.type ?? '',
    name: values.name ?? null,
    match: values.match ?? null,
    action: values.action ?? '',
    detected: values.detected ?? null,
    confidence: values.confidence ?? null,
    filterStrength: values.filterStrength ?? null,
    score: values.score ?? null,
    threshold: values.threshold ?? null,
  };
}

/** The automated reasoning findings name their kind by the member that is set. */
function automatedReasoningFindings(assessment: GuardrailAssessment): GuardrailFindingDto[] {
  return (assessment.automatedReasoningPolicy?.findings ?? []).map((reasoningFinding) => {
    const kind = Object.entries(reasoningFinding).find(([, value]) => value !== undefined)?.[0];
    return finding('AUTOMATED_REASONING', {
      type: (kind ?? 'unknown').toUpperCase(),
      action: 'NONE',
    });
  });
}

/** Every policy's findings of one assessment, in the order of the wizard's steps. */
export function toGuardrailFindings(assessment: GuardrailAssessment): GuardrailFindingDto[] {
  return [
    ...(assessment.contentPolicy?.filters ?? []).map((filter) =>
      finding('CONTENT', {
        type: filter.type,
        action: filter.action,
        detected: filter.detected,
        confidence: filter.confidence,
        filterStrength: filter.filterStrength,
      }),
    ),
    ...(assessment.topicPolicy?.topics ?? []).map((topic) =>
      finding('TOPIC', {
        type: topic.type,
        name: topic.name,
        action: topic.action,
        detected: topic.detected,
      }),
    ),
    ...(assessment.wordPolicy?.customWords ?? []).map((word) =>
      finding('WORD', {
        type: 'CUSTOM_WORD',
        match: word.match,
        action: word.action,
        detected: word.detected,
      }),
    ),
    ...(assessment.wordPolicy?.managedWordLists ?? []).map((word) =>
      finding('WORD', {
        type: word.type,
        match: word.match,
        action: word.action,
        detected: word.detected,
      }),
    ),
    ...(assessment.sensitiveInformationPolicy?.piiEntities ?? []).map((entity) =>
      finding('SENSITIVE_INFORMATION', {
        type: entity.type,
        match: entity.match,
        action: entity.action,
        detected: entity.detected,
      }),
    ),
    ...(assessment.sensitiveInformationPolicy?.regexes ?? []).map((regex) =>
      finding('SENSITIVE_INFORMATION', {
        type: 'REGEX',
        name: regex.name,
        match: regex.match,
        action: regex.action,
        detected: regex.detected,
      }),
    ),
    ...(assessment.contextualGroundingPolicy?.filters ?? []).map((filter) =>
      finding('CONTEXTUAL_GROUNDING', {
        type: filter.type,
        action: filter.action,
        detected: filter.detected,
        score: filter.score,
        threshold: filter.threshold,
      }),
    ),
    ...automatedReasoningFindings(assessment),
  ];
}

export function toApplyGuardrailResultDto(
  response: ApplyGuardrailResponse,
): ApplyGuardrailResultDto {
  return {
    action: response.action ?? 'NONE',
    actionReason: textOrNull(response.actionReason),
    outputs: (response.outputs ?? []).flatMap((output) => (output.text ? [output.text] : [])),
    findings: (response.assessments ?? []).flatMap(toGuardrailFindings),
  };
}

/** Runs the guardrail on a prompt (INPUT) or a model response (OUTPUT). */
export async function applyGuardrail(
  context: BedrockContext,
  identifier: string,
  input: ApplyGuardrailInput,
): Promise<ApplyGuardrailResultDto> {
  const response = await context.runtime().send(
    new ApplyGuardrailCommand({
      guardrailIdentifier: identifier,
      guardrailVersion: input.version,
      source: input.source,
      content: toGuardrailContent(input),
    }),
  );
  return toApplyGuardrailResultDto(response);
}
