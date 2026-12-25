import {
  type Blueprint,
  CreateBlueprintCommand,
  CreateBlueprintVersionCommand,
  DeleteBlueprintCommand,
  GetBlueprintCommand,
  ListBlueprintsCommand,
  type BlueprintSummary,
  type Type,
  UpdateBlueprintCommand,
} from '@aws-sdk/client-bedrock-data-automation';
import { assertLoadedPolicy } from '../../shared/loaded-state.js';
import type { BedrockContext } from '../bedrock-context.js';
import { arnResourceId, settledExceptNotFound, toIsoString } from './build-assess-format.js';

export const BLUEPRINT_TYPES = [
  'DOCUMENT',
  'IMAGE',
  'VIDEO',
  'AUDIO',
] as const satisfies readonly Type[];
export type BlueprintTypeValue = (typeof BLUEPRINT_TYPES)[number];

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

export interface BlueprintDto extends BlueprintSummaryDto {
  /** The working schema as stored; the emulator does not check that it is JSON. */
  schema: string;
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
  schema: string;
  /** The schema as the GET route answered it when the form was opened. */
  loaded?: string;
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

export function toBlueprintDto(blueprint: Blueprint, latestVersion: string | null): BlueprintDto {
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
    schema: blueprint.schema ?? '',
  };
}

function toSummaryDto(blueprint: BlueprintDto): BlueprintSummaryDto {
  return {
    arn: blueprint.arn,
    id: blueprint.id,
    name: blueprint.name,
    type: blueprint.type,
    stage: blueprint.stage,
    latestVersion: blueprint.latestVersion,
    description: blueprint.description,
    className: blueprint.className,
    createdAt: blueprint.createdAt,
    lastModifiedAt: blueprint.lastModifiedAt,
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

async function readBlueprint(context: BedrockContext, blueprintArn: string): Promise<Blueprint> {
  const response = await context.dataAutomation().send(new GetBlueprintCommand({ blueprintArn }));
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
  const blueprints = await settledExceptNotFound(
    summaries.map(async (summary) =>
      toBlueprintDto(
        await readBlueprint(context, summary.blueprintArn ?? ''),
        summary.blueprintVersion ?? null,
      ),
    ),
  );
  return blueprints.map(toSummaryDto);
}

/** Get carries no version number, so the list filtered to this ARN supplies the latest one. */
export async function getBlueprint(context: BedrockContext, arn: string): Promise<BlueprintDto> {
  const [blueprint, summaries] = await Promise.all([
    readBlueprint(context, arn),
    listBlueprintSummaries(context, arn),
  ]);
  return toBlueprintDto(blueprint, summaries[0]?.blueprintVersion ?? null);
}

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
  return toBlueprintDto(response.blueprint, null);
}

/**
 * Replaces the working schema. `loaded` is the schema the form was opened with: a save from an
 * older one is refused. UpdateBlueprint removes the KMS key when a request names none.
 */
export async function updateBlueprintSchema(
  context: BedrockContext,
  arn: string,
  { schema, loaded }: UpdateBlueprintInput,
): Promise<BlueprintDto> {
  const { schema: currentSchema = '', ...current } = await readBlueprint(context, arn);
  assertLoadedPolicy(
    `The schema of blueprint ${current.blueprintName ?? arnResourceId(arn)}`,
    loaded,
    currentSchema,
  );
  const { kmsKeyId, kmsEncryptionContext } = current;
  await context.dataAutomation().send(
    new UpdateBlueprintCommand({
      blueprintArn: arn,
      schema,
      encryptionConfiguration: kmsKeyId ? { kmsKeyId, kmsEncryptionContext } : undefined,
    }),
  );
  return getBlueprint(context, arn);
}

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

/** A snapshot of the current schema, numbered after the latest version. */
export async function createBlueprintVersion(
  context: BedrockContext,
  arn: string,
): Promise<BlueprintVersionDto> {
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
