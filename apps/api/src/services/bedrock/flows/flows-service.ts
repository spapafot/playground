import { isDeepStrictEqual } from 'node:util';
import {
  CreateFlowCommand,
  CreateFlowVersionCommand,
  DeleteFlowCommand,
  DeleteFlowVersionCommand,
  type FlowDefinition,
  type FlowSummary,
  type FlowValidation,
  type FlowVersionSummary,
  GetFlowCommand,
  type GetFlowResponse,
  GetFlowVersionCommand,
  type GetFlowVersionResponse,
  ListFlowsCommand,
  ListFlowVersionsCommand,
  PrepareFlowCommand,
  UpdateFlowCommand,
  ValidateFlowDefinitionCommand,
} from '@aws-sdk/client-bedrock-agent';
import { assertLoadedState } from '../../shared/loaded-state.js';
import { readBack } from '../../shared/read-back.js';
import { afterFinalStep } from '../../shared/reported-rollback.js';
import type { BedrockContext } from '../bedrock-context.js';
import {
  getAgentResourceTags,
  saveAgentResourceTags,
  type SaveTagsInput,
  type TagMap,
} from '../shared/bedrock-tags.js';
import type { CreateFlowInput, UpdateFlowInput } from './flow-schemas.js';

const DRAFT_VERSION = 'DRAFT';

export interface FlowSummaryDto {
  id: string;
  arn: string;
  name: string;
  description: string | null;
  /** NotPrepared, Preparing, Prepared or Failed. */
  status: string;
  createdAt: string | null;
  updatedAt: string | null;
}

export interface FlowValidationDto {
  severity: string;
  message: string;
  /** What makes an expression malformed, for example. */
  cause: string | null;
  /** The node or the connection that the message is about; both null for the whole flow. */
  node: string | null;
  connection: string | null;
}

interface FlowSettingsDto extends FlowSummaryDto {
  roleArn: string;
  kmsKeyArn: string | null;
  /** Null until the first save in the flow builder. */
  definition: FlowDefinition | null;
}

export interface FlowDto extends FlowSettingsDto {
  validations: FlowValidationDto[];
}

export interface FlowVersionSummaryDto {
  version: string;
  status: string;
  createdAt: string | null;
}

export interface FlowVersionDto extends Omit<FlowSettingsDto, 'updatedAt'> {
  version: string;
}

export function toFlowSummaryDto(flow: FlowSummary | GetFlowResponse): FlowSummaryDto {
  return {
    id: flow.id ?? '',
    arn: flow.arn ?? '',
    name: flow.name ?? '',
    description: flow.description || null,
    status: flow.status ?? '',
    createdAt: flow.createdAt?.toISOString() ?? null,
    updatedAt: flow.updatedAt?.toISOString() ?? null,
  };
}

/** The details are a union with one member, named after the kind of problem. */
export function toFlowValidationDto({ severity, message, details }: FlowValidation) {
  const problem = Object.values(details ?? {}).find(
    (value): value is Record<string, unknown> => typeof value === 'object' && value !== null,
  );
  const textOf = (member: string): string | null => {
    const value = problem?.[member];
    return typeof value === 'string' ? value : null;
  };
  return {
    severity: severity ?? '',
    message: message ?? '',
    cause: textOf('cause'),
    node: textOf('node') ?? textOf('loopNode'),
    connection: textOf('connection'),
  } satisfies FlowValidationDto;
}

function toSettings(flow: GetFlowResponse | GetFlowVersionResponse) {
  return {
    roleArn: flow.executionRoleArn ?? '',
    kmsKeyArn: flow.customerEncryptionKeyArn ?? null,
    definition: flow.definition ?? null,
  };
}

export function toFlowVersionDto(flow: GetFlowVersionResponse): FlowVersionDto {
  return {
    id: flow.id ?? '',
    arn: flow.arn ?? '',
    name: flow.name ?? '',
    description: flow.description || null,
    status: flow.status ?? '',
    version: flow.version ?? '',
    createdAt: flow.createdAt?.toISOString() ?? null,
    ...toSettings(flow),
  };
}

export async function listFlows(context: BedrockContext): Promise<FlowSummaryDto[]> {
  const flows: FlowSummaryDto[] = [];
  let nextToken: string | undefined;
  do {
    const response = await context.agent().send(new ListFlowsCommand({ nextToken }));
    flows.push(...(response.flowSummaries ?? []).map(toFlowSummaryDto));
    nextToken = response.nextToken;
  } while (nextToken);
  return flows;
}

/** GetFlow has messages only after a failed prepare, and never the warnings of a prepared flow. */
async function validateDefinition(
  context: BedrockContext,
  definition: FlowDefinition | undefined,
): Promise<FlowValidationDto[]> {
  if (!definition) return [];
  const { validations } = await context
    .agent()
    .send(new ValidateFlowDefinitionCommand({ definition }));
  return (validations ?? []).map(toFlowValidationDto);
}

function readFlow(context: BedrockContext, id: string): Promise<GetFlowResponse> {
  return context.agent().send(new GetFlowCommand({ flowIdentifier: id }));
}

export async function getFlow(context: BedrockContext, id: string): Promise<FlowDto> {
  const flow = await readFlow(context, id);
  return {
    ...toFlowSummaryDto(flow),
    ...toSettings(flow),
    validations: await validateDefinition(context, flow.definition),
  };
}

/** A flow runs only after a prepare, and every update makes one necessary. */
async function prepareFlow(context: BedrockContext, id: string): Promise<void> {
  await context.agent().send(new PrepareFlowCommand({ flowIdentifier: id }));
}

export async function createFlow(
  context: BedrockContext,
  { name, description, roleArn, kmsKeyArn, definition, tags }: CreateFlowInput,
): Promise<FlowSummaryDto> {
  const flow = await context.agent().send(
    new CreateFlowCommand({
      name,
      description: description || undefined,
      executionRoleArn: roleArn,
      customerEncryptionKeyArn: kmsKeyArn,
      definition,
      tags,
    }),
  );
  if (definition) {
    await afterFinalStep(`The flow ${name} was created, but it could not be prepared.`, () =>
      prepareFlow(context, flow.id ?? ''),
    );
  }
  return toFlowSummaryDto(flow);
}

/** Copies the draft with its settings, without the versions, the aliases and the tags. */
export async function duplicateFlow(
  context: BedrockContext,
  id: string,
  name: string,
): Promise<FlowSummaryDto> {
  const source = await readFlow(context, id);
  return createFlow(context, {
    name,
    description: source.description,
    roleArn: source.executionRoleArn ?? '',
    kmsKeyArn: source.customerEncryptionKeyArn,
    definition: source.definition,
  });
}

/** The definition is one value: a save over one that was changed elsewhere is refused. */
function assertDefinitionNotChanged(
  { definition, loaded }: UpdateFlowInput,
  current: FlowDefinition | undefined,
): void {
  if (!definition || !loaded || isDeepStrictEqual(definition, current)) return;
  assertLoadedState('The flow', loaded.definition, current ?? null);
}

/**
 * UpdateFlow replaces the draft and drops what a request leaves out, so the draft is read first
 * and goes back with the changes. Then the flow is prepared again, as it could not run otherwise.
 * Answers the saved flow with what is wrong with it.
 */
export async function updateFlow(
  context: BedrockContext,
  id: string,
  input: UpdateFlowInput,
): Promise<FlowDto> {
  const stored = await readFlow(context, id);
  assertDefinitionNotChanged(input, stored.definition);
  const definition = input.definition ?? stored.definition;
  await context.agent().send(
    new UpdateFlowCommand({
      flowIdentifier: id,
      name: input.name ?? stored.name,
      description: (input.description ?? stored.description) || undefined,
      executionRoleArn: input.roleArn ?? stored.executionRoleArn,
      customerEncryptionKeyArn: stored.customerEncryptionKeyArn,
      definition,
    }),
  );
  if (definition) {
    await afterFinalStep('The flow was saved, but it could not be prepared.', () =>
      prepareFlow(context, id),
    );
  }
  return readBack('The flow was saved', () => getFlow(context, id));
}

/** Also deletes the versions and the aliases; Bedrock refuses a flow with aliases otherwise. */
export async function deleteFlow(context: BedrockContext, id: string): Promise<void> {
  await context
    .agent()
    .send(new DeleteFlowCommand({ flowIdentifier: id, skipResourceInUseCheck: true }));
}

function toVersionSummaryDto(
  version: FlowVersionSummary | GetFlowVersionResponse,
): FlowVersionSummaryDto {
  return {
    version: version.version ?? '',
    status: version.status ?? '',
    createdAt: version.createdAt?.toISOString() ?? null,
  };
}

/** Without the working draft, which Bedrock lists among the versions. */
export async function listFlowVersions(
  context: BedrockContext,
  id: string,
): Promise<FlowVersionSummaryDto[]> {
  const versions: FlowVersionSummaryDto[] = [];
  let nextToken: string | undefined;
  do {
    const response = await context
      .agent()
      .send(new ListFlowVersionsCommand({ flowIdentifier: id, nextToken }));
    versions.push(...(response.flowVersionSummaries ?? []).map(toVersionSummaryDto));
    nextToken = response.nextToken;
  } while (nextToken);
  return versions.filter(({ version }) => version !== DRAFT_VERSION);
}

export async function getFlowVersion(
  context: BedrockContext,
  id: string,
  version: string,
): Promise<FlowVersionDto> {
  return toFlowVersionDto(
    await context
      .agent()
      .send(new GetFlowVersionCommand({ flowIdentifier: id, flowVersion: version })),
  );
}

export async function publishFlowVersion(
  context: BedrockContext,
  id: string,
): Promise<FlowVersionSummaryDto> {
  return toVersionSummaryDto(
    await context.agent().send(new CreateFlowVersionCommand({ flowIdentifier: id })),
  );
}

export async function deleteFlowVersion(
  context: BedrockContext,
  id: string,
  version: string,
): Promise<void> {
  await context
    .agent()
    .send(new DeleteFlowVersionCommand({ flowIdentifier: id, flowVersion: version }));
}

async function flowArn(context: BedrockContext, id: string): Promise<string> {
  return (await readFlow(context, id)).arn ?? '';
}

export async function getFlowTags(context: BedrockContext, id: string): Promise<TagMap> {
  return getAgentResourceTags(context.agent(), await flowArn(context, id));
}

export async function setFlowTags(
  context: BedrockContext,
  id: string,
  input: SaveTagsInput,
): Promise<void> {
  await saveAgentResourceTags(context.agent(), await flowArn(context, id), input);
}
