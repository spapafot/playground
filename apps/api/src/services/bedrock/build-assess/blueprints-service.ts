import {
  type Blueprint,
  type BlueprintStage,
  CopyBlueprintStageCommand,
  CreateBlueprintCommand,
  CreateBlueprintVersionCommand,
  DeleteBlueprintCommand,
  GetBlueprintCommand,
  ListBlueprintsCommand,
  type BlueprintSummary,
  type Type,
  UpdateBlueprintCommand,
} from '@aws-sdk/client-bedrock-data-automation';
import {
  assertLoadedPolicy,
  assertLoadedState,
  changedSinceOpenedError,
} from '../../shared/loaded-state.js';
import type { BedrockContext } from '../bedrock-context.js';
import { arnResourceId, settledExceptNotFound, toIsoString } from './build-assess-format.js';

export const BLUEPRINT_TYPES = [
  'DOCUMENT',
  'IMAGE',
  'VIDEO',
  'AUDIO',
] as const satisfies readonly Type[];
export type BlueprintTypeValue = (typeof BLUEPRINT_TYPES)[number];

export const BLUEPRINT_STAGES = [
  'LIVE',
  'DEVELOPMENT',
] as const satisfies readonly BlueprintStage[];
export type BlueprintStageValue = (typeof BLUEPRINT_STAGES)[number];

/** The stage, class, description and last change are those of the stage that was changed last. */
export interface BlueprintSummaryDto {
  arn: string;
  /** The last segment of the ARN, the console's "Blueprint Id". */
  id: string;
  name: string;
  /** The modality: DOCUMENT, IMAGE, VIDEO or AUDIO. */
  type: string | null;
  stage: string | null;
  /** The newest version CreateBlueprintVersion made, or null when there is none. */
  latestVersion: string | null;
  /** The schema's "description" member. */
  description: string | null;
  /** The schema's "class" member. */
  className: string | null;
  createdAt: string | null;
  lastModifiedAt: string | null;
}

/** What a stage holds. The two stages of a blueprint change apart from each other. */
export interface BlueprintStageDto {
  stage: string | null;
  description: string | null;
  className: string | null;
  /** The working schema as stored; the emulator does not check that it is JSON. */
  schema: string;
  kmsKeyId: string | null;
  lastModifiedAt: string | null;
}

export interface BlueprintDto extends BlueprintSummaryDto {
  /** The stages that the blueprint has, LIVE first. */
  stages: BlueprintStageDto[];
}

export interface BlueprintVersionDto {
  version: string;
  stage: string | null;
  description: string | null;
  className: string | null;
  schema: string;
  lastModifiedAt: string | null;
}

export interface CreateBlueprintInput {
  name: string;
  type: BlueprintTypeValue;
  schema: string;
}

export interface UpdateBlueprintInput {
  stage: BlueprintStageValue;
  schema: string;
  /** The schema as the GET route answered it when the form was opened. */
  loaded?: string;
}

/** The part of a stage that a copy to it replaces. */
type StageContent = Pick<BlueprintStageDto, 'schema' | 'kmsKeyId'>;

export interface CopyBlueprintStageInput {
  sourceStage: BlueprintStageValue;
  targetStage: BlueprintStageValue;
  /** Both stages as the dialog showed them; null for a stage that the blueprint did not have. */
  loaded?: { source: StageContent; target: StageContent | null };
}

interface SchemaLabels {
  description: string | null;
  className: string | null;
}

function textMember(value: unknown): string | null {
  return typeof value === 'string' && value !== '' ? value : null;
}

/** The console's Description and Class columns read the schema; an unreadable schema has none. */
export function readSchemaLabels(schema: string | undefined): SchemaLabels {
  if (!schema) return { description: null, className: null };
  try {
    const parsed: unknown = JSON.parse(schema);
    if (typeof parsed !== 'object' || parsed === null)
      return { description: null, className: null };
    const members = parsed as Record<string, unknown>;
    return { description: textMember(members.description), className: textMember(members.class) };
  } catch {
    return { description: null, className: null };
  }
}

function toSummaryDto(blueprint: Blueprint, latestVersion: string | null): BlueprintSummaryDto {
  const arn = blueprint.blueprintArn ?? '';
  return {
    arn,
    id: arnResourceId(arn),
    name: blueprint.blueprintName ?? arnResourceId(arn),
    type: blueprint.type ?? null,
    stage: blueprint.blueprintStage ?? null,
    latestVersion,
    ...readSchemaLabels(blueprint.schema),
    createdAt: toIsoString(blueprint.creationTime),
    lastModifiedAt: toIsoString(blueprint.lastModifiedTime),
  };
}

function toStageDto(blueprint: Blueprint): BlueprintStageDto {
  return {
    stage: blueprint.blueprintStage ?? null,
    ...readSchemaLabels(blueprint.schema),
    schema: blueprint.schema ?? '',
    kmsKeyId: blueprint.kmsKeyId ?? null,
    lastModifiedAt: toIsoString(blueprint.lastModifiedTime),
  };
}

function toVersionDto(blueprint: Blueprint, version: string): BlueprintVersionDto {
  return {
    version: blueprint.blueprintVersion ?? version,
    stage: blueprint.blueprintStage ?? null,
    ...readSchemaLabels(blueprint.schema),
    schema: blueprint.schema ?? '',
    lastModifiedAt: toIsoString(blueprint.lastModifiedTime),
  };
}

async function listBlueprintSummaries(
  context: BedrockContext,
  blueprintArn?: string,
): Promise<BlueprintSummary[]> {
  const summaries: BlueprintSummary[] = [];
  let nextToken: string | undefined;
  do {
    const response = await context.dataAutomation().send(
      new ListBlueprintsCommand({
        blueprintArn,
        resourceOwner: 'ACCOUNT',
        blueprintStageFilter: 'ALL',
        nextToken,
      }),
    );
    summaries.push(...(response.blueprints ?? []));
    nextToken = response.nextToken;
  } while (nextToken);
  return summaries;
}

/** Without a stage, the stage that was changed last. */
async function readBlueprint(
  context: BedrockContext,
  blueprintArn: string,
  blueprintStage?: BlueprintStageValue,
): Promise<Blueprint> {
  const response = await context
    .dataAutomation()
    .send(new GetBlueprintCommand({ blueprintArn, blueprintStage }));
  if (!response.blueprint)
    throw new Error(`GetBlueprint answered no blueprint for ${blueprintArn}`);
  return response.blueprint;
}

/**
 * The account's blueprints. The emulator's list holds only the ARN, the creation time and the
 * latest version (no name or modality), so each blueprint is read too.
 */
export async function listBlueprints(context: BedrockContext): Promise<BlueprintSummaryDto[]> {
  const summaries = await listBlueprintSummaries(context);
  return settledExceptNotFound(
    summaries.map(async (summary) =>
      toSummaryDto(
        await readBlueprint(context, summary.blueprintArn ?? ''),
        summary.blueprintVersion ?? null,
      ),
    ),
  );
}

/** The stages of the asked ones that the blueprint has. */
function readStages(
  context: BedrockContext,
  arn: string,
  stages: readonly BlueprintStageValue[],
): Promise<Blueprint[]> {
  return settledExceptNotFound(stages.map((stage) => readBlueprint(context, arn, stage)));
}

/** Get carries no version number, so the list filtered to this ARN supplies the latest one. */
export async function getBlueprint(context: BedrockContext, arn: string): Promise<BlueprintDto> {
  const [blueprint, summaries, stages] = await Promise.all([
    readBlueprint(context, arn),
    listBlueprintSummaries(context, arn),
    readStages(context, arn, BLUEPRINT_STAGES),
  ]);
  return {
    ...toSummaryDto(blueprint, summaries[0]?.blueprintVersion ?? null),
    stages: stages.map(toStageDto),
  };
}

/** Created without a stage, so the blueprint is LIVE, as Bedrock's default. */
export async function createBlueprint(
  context: BedrockContext,
  input: CreateBlueprintInput,
): Promise<BlueprintDto> {
  const response = await context.dataAutomation().send(
    new CreateBlueprintCommand({
      blueprintName: input.name,
      type: input.type,
      schema: input.schema,
    }),
  );
  if (!response.blueprint)
    throw new Error(`CreateBlueprint answered no blueprint for ${input.name}`);
  return { ...toSummaryDto(response.blueprint, null), stages: [toStageDto(response.blueprint)] };
}

/**
 * Replaces the working schema of a stage. `loaded` is the schema the form was opened with: a save from an
 * older one is refused. UpdateBlueprint removes the KMS key when a request names none.
 */
export async function updateBlueprintSchema(
  context: BedrockContext,
  arn: string,
  { stage, schema, loaded }: UpdateBlueprintInput,
): Promise<BlueprintDto> {
  const { schema: currentSchema = '', ...current } = await readBlueprint(context, arn, stage);
  assertLoadedPolicy(
    `The schema of blueprint ${current.blueprintName ?? arnResourceId(arn)}`,
    loaded,
    currentSchema,
  );
  const { kmsKeyId, kmsEncryptionContext } = current;
  await context.dataAutomation().send(
    new UpdateBlueprintCommand({
      blueprintArn: arn,
      blueprintStage: stage,
      schema,
      encryptionConfiguration: kmsKeyId ? { kmsKeyId, kmsEncryptionContext } : undefined,
    }),
  );
  return getBlueprint(context, arn);
}

function contentOf(blueprint: Blueprint | undefined): StageContent | null {
  if (!blueprint) return null;
  const { schema, kmsKeyId } = toStageDto(blueprint);
  return { schema, kmsKeyId };
}

/**
 * Bedrock replaces the schema and the KMS key of the target stage without a question, so the copy
 * is refused when one of the stages is no longer what the dialog showed.
 */
export async function copyBlueprintStage(
  context: BedrockContext,
  arn: string,
  { sourceStage, targetStage, loaded }: CopyBlueprintStageInput,
): Promise<BlueprintDto> {
  const [source, [target]] = await Promise.all([
    readBlueprint(context, arn, sourceStage),
    readStages(context, arn, [targetStage]),
  ]);
  assertLoadedState(`Blueprint ${source.blueprintName ?? arnResourceId(arn)}`, loaded, {
    source: contentOf(source),
    target: contentOf(target),
  });
  await context
    .dataAutomation()
    .send(new CopyBlueprintStageCommand({ blueprintArn: arn, sourceStage, targetStage }));
  return getBlueprint(context, arn);
}

/** Deletes both stages and every version. */
export async function deleteBlueprint(context: BedrockContext, arn: string): Promise<void> {
  await context.dataAutomation().send(new DeleteBlueprintCommand({ blueprintArn: arn }));
}

/**
 * There is no ListBlueprintVersions: versions are numbered 1 up to the latest, and each is read.
 * A deleted version answers ResourceNotFoundException and is left out. Newest first.
 */
export async function listBlueprintVersions(
  context: BedrockContext,
  arn: string,
): Promise<BlueprintVersionDto[]> {
  const [summary] = await listBlueprintSummaries(context, arn);
  const latest = Number(summary?.blueprintVersion ?? 0);
  const versionNumbers = Array.from({ length: Number.isInteger(latest) ? latest : 0 }, (_, index) =>
    String(latest - index),
  );
  return settledExceptNotFound(
    versionNumbers.map(async (version) => {
      const response = await context
        .dataAutomation()
        .send(new GetBlueprintCommand({ blueprintArn: arn, blueprintVersion: version }));
      if (!response.blueprint) throw new Error(`GetBlueprint answered no version ${version}`);
      return toVersionDto(response.blueprint, version);
    }),
  );
}

/**
 * A snapshot of a schema, numbered after the latest version. Bedrock takes the stage that was
 * changed last and no other; `stage` is the one that the caller expects.
 */
export async function createBlueprintVersion(
  context: BedrockContext,
  arn: string,
  stage: BlueprintStageValue,
): Promise<BlueprintVersionDto> {
  const { blueprintName, blueprintStage } = await readBlueprint(context, arn);
  if (blueprintStage !== stage) {
    throw changedSinceOpenedError(`Blueprint ${blueprintName ?? arnResourceId(arn)}`);
  }
  const response = await context
    .dataAutomation()
    .send(new CreateBlueprintVersionCommand({ blueprintArn: arn }));
  if (!response.blueprint)
    throw new Error(`CreateBlueprintVersion answered no blueprint for ${arn}`);
  return toVersionDto(response.blueprint, response.blueprint.blueprintVersion ?? '');
}

export async function deleteBlueprintVersion(
  context: BedrockContext,
  arn: string,
  version: string,
): Promise<void> {
  await context
    .dataAutomation()
    .send(new DeleteBlueprintCommand({ blueprintArn: arn, blueprintVersion: version }));
}
