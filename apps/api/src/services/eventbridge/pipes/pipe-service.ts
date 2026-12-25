import { isDeepStrictEqual } from 'node:util';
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
import { changedSinceOpenedError } from '../../shared/loaded-state.js';
import { assertNotChangedByBoth, assertSameSwitch, mergeEdit } from '../../shared/merge-edit.js';
import { saveTags, type TagsChange } from '../../shared/save-tags.js';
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
  type PipeSourceChange,
  pipeSourceKind,
  type PipeSourceSettings,
  type PipeSourceSettingsInput,
  toCreatedSourceParameters,
  toFilterCriteria,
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

/** The settings of a pipe that exists: it can have no batch size of its own. */
export interface PipeSettings extends Omit<PipeInput, 'source'> {
  source: PipeSourceChange;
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

/** The stored pipe in the shape that its form sends. */
function toPipeSettings(pipe: DescribePipeCommandOutput): PipeSettings {
  const { source, target, logging, ...detail } = toPipeDetail(pipe);
  const { stream } = source;
  return {
    description: detail.description ?? undefined,
    source: {
      batchSize: source.batchSize ?? undefined,
      batchingWindowInSeconds: source.batchingWindowInSeconds,
      stream: stream
        ? {
            ...stream,
            startingAt: stream.startingAt ?? undefined,
            deadLetterQueueArn: stream.deadLetterQueueArn ?? undefined,
          }
        : undefined,
    },
    filters: detail.filters,
    enrichment: detail.enrichmentArn
      ? {
          arn: detail.enrichmentArn,
          inputTemplate: detail.enrichmentInputTemplate ?? undefined,
        }
      : undefined,
    target: {
      arn: detail.targetArn,
      inputTemplate: target.inputTemplate ?? undefined,
      waitsForResponse: target.waitsForResponse,
      sqsMessageGroupId: target.sqsMessageGroupId ?? undefined,
      sqsMessageDeduplicationId: target.sqsMessageDeduplicationId ?? undefined,
      kinesisPartitionKey: target.kinesisPartitionKey ?? undefined,
      event: {
        source: target.event.source ?? undefined,
        detailType: target.event.detailType ?? undefined,
      },
    },
    roleArn: detail.roleArn,
    logging: logging ? { ...logging, logGroupName: logging.logGroupName ?? undefined } : undefined,
    kmsKeyArn: detail.kmsKeyArn ?? undefined,
  };
}

/**
 * Refuses edited settings of a target or an enrichment that is another one by now, and an input
 * template that changed on both sides.
 */
function assertSameResource(
  subject: string,
  current: PipeEnrichmentInput | undefined,
  edited: PipeEnrichmentInput | undefined,
  loaded: PipeEnrichmentInput | undefined,
): void {
  if (isDeepStrictEqual(edited, loaded) || edited?.arn !== loaded?.arn) return;
  if (current?.arn !== loaded?.arn) throw changedSinceOpenedError(subject);
  if (!current || !edited) return;
  assertNotChangedByBoth(subject, { current, edited, loaded }, ['inputTemplate']);
}

/** The edits since `loaded` on top of the stored pipe. Refused for a text that changed on both sides. */
function mergePipeSettings(
  name: string,
  current: PipeSettings,
  edited: PipeSettings,
  loaded: PipeSettings | undefined,
): PipeSettings {
  if (!loaded) return edited;
  assertNotChangedByBoth(`The filters of ${name}`, { current, edited, loaded }, ['filters']);
  assertSameResource(
    `The enrichment of ${name}`,
    current.enrichment,
    edited.enrichment,
    loaded.enrichment,
  );
  assertSameResource(`The target of ${name}`, current.target, edited.target, loaded.target);
  assertSameSwitch(`The logs of ${name}`, { current, edited, loaded }, 'logging');
  const merged = mergeEdit(current, edited, loaded, { nested: ['enrichment', 'logging'] });
  return {
    ...merged,
    // The settings of another target or enrichment don't fit a new one, so that is taken as sent
    source: mergeEdit(current.source, edited.source, loaded.source, { nested: ['stream'] }),
    enrichment:
      edited.enrichment?.arn === loaded.enrichment?.arn ? merged.enrichment : edited.enrichment,
    target:
      edited.target.arn === loaded.target.arn
        ? mergeEdit(current.target, edited.target, loaded.target, { nested: ['event'] })
        : edited.target,
  };
}

/**
 * Saves what changed since `loaded`. UpdatePipe keeps what it isn't sent, so a setting that was
 * cleared goes as an empty one. It replaces the parameters of one service, such as those of a
 * queue, and the log configuration as a whole.
 */
export async function updatePipe(
  context: EventBridgeContext,
  name: string,
  edited: PipeSettings,
  loaded?: PipeSettings,
): Promise<string> {
  const current = await describePipe(context, name);
  const settings = mergePipeSettings(name, toPipeSettings(current), edited, loaded);
  const { enrichment, target } = settings;
  const isChanged = (setting: keyof PipeSettings) =>
    !loaded || !isDeepStrictEqual(edited[setting], loaded[setting]);
  const sourceParameters = {
    ...(isChanged('source') &&
      toUpdatedSourceParameters(pipeSourceKind(current.Source ?? ''), settings.source)),
    ...(isChanged('filters') && { FilterCriteria: toFilterCriteria(settings.filters) }),
  };
  const response = await context.pipes().send(
    new UpdatePipeCommand({
      Name: name,
      RoleArn: settings.roleArn,
      ...(isChanged('description') && { Description: settings.description ?? '' }),
      ...(Object.keys(sourceParameters).length > 0 && { SourceParameters: sourceParameters }),
      ...(isChanged('enrichment') && {
        Enrichment: enrichment?.arn ?? '',
        EnrichmentParameters: {
          ...(enrichment?.arn === current.Enrichment ? current.EnrichmentParameters : {}),
          InputTemplate: enrichment?.inputTemplate ?? '',
        },
      }),
      ...(isChanged('target') && {
        Target: target.arn,
        TargetParameters: toSdkTargetParameters(
          target,
          target.arn === current.Target ? current.TargetParameters : undefined,
        ),
      }),
      ...(isChanged('logging') && {
        LogConfiguration: await prepareLogConfiguration(
          context,
          settings.logging,
          current.LogConfiguration,
        ),
      }),
      ...(isChanged('kmsKeyArn') && { KmsKeyIdentifier: settings.kmsKeyArn ?? '' }),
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

/** Saves what the user changed in the pipe's tags. */
export async function setPipeTags(
  context: EventBridgeContext,
  name: string,
  change: TagsChange,
): Promise<void> {
  const { Arn: resourceArn, Tags: currentTags = {} } = await describePipe(context, name);
  await saveTags(currentTags, change, {
    remove: (tagKeys) => context.pipes().send(new UntagResourceCommand({ resourceArn, tagKeys })),
    set: (tags) => context.pipes().send(new TagResourceCommand({ resourceArn, tags })),
  });
}
