import {
  CreatePipeCommand,
  DeletePipeCommand,
  DescribePipeCommand,
  type DescribePipeCommandOutput,
  paginateListPipes,
  type Pipe,
  type PipeState,
  type RequestedPipeState,
  StartPipeCommand,
  StopPipeCommand,
  TagResourceCommand,
  UntagResourceCommand,
  UpdatePipeCommand,
} from '@aws-sdk/client-pipes';
import { diffTags } from '../../shared/tags.js';
import { emptyToNull } from '../eventbridge-common.js';
import type { EventBridgeContext } from '../eventbridge-context.js';
import { type TargetKind, targetKindFromArn } from '../targets/target-kind.js';
import {
  type PipeLogging,
  type PipeLoggingInput,
  prepareLogConfiguration,
  toPipeLogging,
} from './pipe-logging.js';
import {
  type PipeSourceKind,
  pipeSourceKind,
  type PipeSourceSettings,
  type PipeSourceSettingsInput,
  toCreatedSourceParameters,
  toPipeFilters,
  toPipeSourceSettings,
  toUpdatedSourceParameters,
} from './pipe-source.js';
import {
  type PipeEnrichmentInput,
  type PipeTargetInput,
  type PipeTargetSettings,
  toPipeTargetSettings,
  toSdkTargetParameters,
} from './pipe-target.js';

export interface PipeSummary {
  name: string;
  arn: string;
  state: PipeState;
  stateReason: string | null;
  sourceArn: string;
  sourceKind: PipeSourceKind;
  enrichmentArn: string | null;
  targetArn: string;
  targetKind: TargetKind;
  createdAt: string | null;
  modifiedAt: string | null;
}

export interface PipeDetail extends PipeSummary {
  description: string | null;
  roleArn: string;
  source: PipeSourceSettings;
  filters: string[];
  enrichmentInputTemplate: string | null;
  target: PipeTargetSettings;
  logging: PipeLogging | null;
  kmsKeyArn: string | null;
  tags: Record<string, string>;
}

export interface PipeInput {
  description?: string;
  source: PipeSourceSettingsInput;
  filters: string[];
  enrichment?: PipeEnrichmentInput;
  target: PipeTargetInput;
  roleArn: string;
  logging?: PipeLoggingInput;
  kmsKeyArn?: string;
}

export interface CreatePipeInput extends PipeInput {
  name: string;
  state: RequestedPipeState;
  sourceArn: string;
  tags: Record<string, string>;
}

function toPipeSummary(pipe: Pipe | DescribePipeCommandOutput): PipeSummary {
  const sourceArn = pipe.Source ?? '';
  const targetArn = pipe.Target ?? '';
  return {
    name: pipe.Name ?? '',
    arn: pipe.Arn ?? '',
    state: pipe.CurrentState ?? 'STOPPED',
    stateReason: emptyToNull(pipe.StateReason),
    sourceArn,
    sourceKind: pipeSourceKind(sourceArn),
    enrichmentArn: emptyToNull(pipe.Enrichment),
    targetArn,
    targetKind: targetKindFromArn(targetArn),
    createdAt: pipe.CreationTime?.toISOString() ?? null,
    modifiedAt: pipe.LastModifiedTime?.toISOString() ?? null,
  };
}

function toPipeDetail(pipe: DescribePipeCommandOutput): PipeDetail {
  return {
    ...toPipeSummary(pipe),
    description: emptyToNull(pipe.Description),
    roleArn: pipe.RoleArn ?? '',
    source: toPipeSourceSettings(pipe.SourceParameters),
    filters: toPipeFilters(pipe.SourceParameters),
    enrichmentInputTemplate: emptyToNull(pipe.EnrichmentParameters?.InputTemplate),
    target: toPipeTargetSettings(pipe.TargetParameters),
    logging: toPipeLogging(pipe.LogConfiguration),
    kmsKeyArn: emptyToNull(pipe.KmsKeyIdentifier),
    tags: pipe.Tags ?? {},
  };
}

/** Every pipe, or the pipes whose source ARN starts with the given text. */
export async function listPipes(
  context: EventBridgeContext,
  sourceArn?: string,
): Promise<PipeSummary[]> {
  const pipes: PipeSummary[] = [];
  const pages = paginateListPipes({ client: context.pipes() }, { SourcePrefix: sourceArn });
  for await (const page of pages) pipes.push(...(page.Pipes ?? []).map(toPipeSummary));
  return pipes;
}

function describePipe(
  context: EventBridgeContext,
  name: string,
): Promise<DescribePipeCommandOutput> {
  return context.pipes().send(new DescribePipeCommand({ Name: name }));
}

export async function getPipe(context: EventBridgeContext, name: string): Promise<PipeDetail> {
  return toPipeDetail(await describePipe(context, name));
}

export async function createPipe(
  context: EventBridgeContext,
  input: CreatePipeInput,
): Promise<string> {
  const { enrichment, tags } = input;
  const response = await context.pipes().send(
    new CreatePipeCommand({
      Name: input.name,
      Description: input.description,
      DesiredState: input.state,
      Source: input.sourceArn,
      SourceParameters: toCreatedSourceParameters(
        pipeSourceKind(input.sourceArn),
        input.source,
        input.filters,
      ),
      Enrichment: enrichment?.arn,
      EnrichmentParameters: enrichment?.inputTemplate
        ? { InputTemplate: enrichment.inputTemplate }
        : undefined,
      Target: input.target.arn,
      TargetParameters: toSdkTargetParameters(input.target),
      RoleArn: input.roleArn,
      LogConfiguration: await prepareLogConfiguration(context, input.logging),
      KmsKeyIdentifier: input.kmsKeyArn,
      Tags: Object.keys(tags).length > 0 ? tags : undefined,
    }),
  );
  return response.Arn ?? '';
}

/** UpdatePipe keeps what it isn't sent, so a setting without a value is sent as an empty one. */
export async function updatePipe(
  context: EventBridgeContext,
  name: string,
  input: PipeInput,
): Promise<string> {
  const current = await describePipe(context, name);
  const { enrichment } = input;
  const isSameEnrichment = enrichment?.arn === current.Enrichment;
  const response = await context.pipes().send(
    new UpdatePipeCommand({
      Name: name,
      Description: input.description ?? '',
      SourceParameters: toUpdatedSourceParameters(
        pipeSourceKind(current.Source ?? ''),
        input.source,
        input.filters,
      ),
      Enrichment: enrichment?.arn ?? '',
      EnrichmentParameters: {
        ...(isSameEnrichment ? current.EnrichmentParameters : {}),
        InputTemplate: enrichment?.inputTemplate ?? '',
      },
      Target: input.target.arn,
      TargetParameters: toSdkTargetParameters(
        input.target,
        input.target.arn === current.Target ? current.TargetParameters : undefined,
      ),
      RoleArn: input.roleArn,
      LogConfiguration: await prepareLogConfiguration(context, input.logging),
      KmsKeyIdentifier: input.kmsKeyArn ?? '',
    }),
  );
  return response.Arn ?? '';
}

export async function startPipe(context: EventBridgeContext, name: string): Promise<void> {
  await context.pipes().send(new StartPipeCommand({ Name: name }));
}

export async function stopPipe(context: EventBridgeContext, name: string): Promise<void> {
  await context.pipes().send(new StopPipeCommand({ Name: name }));
}

export async function deletePipe(context: EventBridgeContext, name: string): Promise<void> {
  await context.pipes().send(new DeletePipeCommand({ Name: name }));
}

/** Replaces the pipe's tags with the given set. */
export async function setPipeTags(
  context: EventBridgeContext,
  name: string,
  tags: Record<string, string>,
): Promise<void> {
  const { Arn: resourceArn, Tags: currentTags = {} } = await describePipe(context, name);
  const { removedKeys, changedTags } = diffTags(currentTags, tags);
  if (removedKeys.length > 0) {
    await context.pipes().send(new UntagResourceCommand({ resourceArn, tagKeys: removedKeys }));
  }
  if (Object.keys(changedTags).length > 0) {
    await context.pipes().send(new TagResourceCommand({ resourceArn, tags: changedTags }));
  }
}
