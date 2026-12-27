import {
  type CommitmentDuration,
  CreateProvisionedModelThroughputCommand,
  DeleteProvisionedModelThroughputCommand,
  GetProvisionedModelThroughputCommand,
  type GetProvisionedModelThroughputResponse,
  ListProvisionedModelThroughputsCommand,
  type ProvisionedModelSummary,
} from '@aws-sdk/client-bedrock';
import type { BedrockContext } from '../bedrock-context.js';
import {
  getResourceTags,
  type SaveTagsInput,
  saveResourceTags,
  type TagMap,
  toBedrockTags,
} from '../shared/bedrock-tags.js';
import { toIsoString } from './inference-format.js';

/** Without a term the emulator refuses each purchase: it has no model units for that. */
export const COMMITMENT_TERMS = [
  'OneMonth',
  'SixMonths',
] as const satisfies readonly CommitmentDuration[];

export interface ProvisionedThroughputDto {
  arn: string;
  name: string;
  /** Creating, InService, Updating or Failed. */
  status: string | null;
  /** Why it failed. The list does not have it. */
  failureMessage: string | null;
  modelArn: string;
  modelUnits: number;
  /** OneMonth or SixMonths, or null without a commitment. */
  commitmentTerm: string | null;
  commitmentEndsAt: string | null;
  createdAt: string | null;
  updatedAt: string | null;
}

export interface PurchaseProvisionedThroughputInput {
  name: string;
  modelId: string;
  modelUnits: number;
  commitmentTerm: (typeof COMMITMENT_TERMS)[number];
  tags: TagMap;
}

type ProvisionedThroughputShape = ProvisionedModelSummary & {
  failureMessage?: GetProvisionedModelThroughputResponse['failureMessage'];
};

function toProvisionedThroughputDto(
  throughput: ProvisionedThroughputShape,
): ProvisionedThroughputDto {
  return {
    arn: throughput.provisionedModelArn ?? '',
    name: throughput.provisionedModelName ?? '',
    status: throughput.status ?? null,
    failureMessage: throughput.failureMessage ?? null,
    modelArn: throughput.modelArn ?? '',
    modelUnits: throughput.modelUnits ?? 0,
    commitmentTerm: throughput.commitmentDuration ?? null,
    commitmentEndsAt: toIsoString(throughput.commitmentExpirationTime),
    createdAt: toIsoString(throughput.creationTime),
    updatedAt: toIsoString(throughput.lastModifiedTime),
  };
}

export async function listProvisionedThroughputs(
  context: BedrockContext,
): Promise<ProvisionedThroughputDto[]> {
  const throughputs: ProvisionedThroughputDto[] = [];
  let nextToken: string | undefined;
  do {
    const response = await context
      .bedrock()
      .send(new ListProvisionedModelThroughputsCommand({ nextToken }));
    throughputs.push(...(response.provisionedModelSummaries ?? []).map(toProvisionedThroughputDto));
    nextToken = response.nextToken;
  } while (nextToken);
  return throughputs;
}

export async function getProvisionedThroughput(
  context: BedrockContext,
  arn: string,
): Promise<ProvisionedThroughputDto> {
  const response = await context
    .bedrock()
    .send(new GetProvisionedModelThroughputCommand({ provisionedModelId: arn }));
  return toProvisionedThroughputDto(response);
}

export async function purchaseProvisionedThroughput(
  context: BedrockContext,
  input: PurchaseProvisionedThroughputInput,
): Promise<ProvisionedThroughputDto> {
  const tags = toBedrockTags(input.tags);
  const { provisionedModelArn = '' } = await context.bedrock().send(
    new CreateProvisionedModelThroughputCommand({
      provisionedModelName: input.name,
      modelId: input.modelId,
      modelUnits: input.modelUnits,
      commitmentDuration: input.commitmentTerm,
      tags: tags.length > 0 ? tags : undefined,
    }),
  );
  return getProvisionedThroughput(context, provisionedModelArn);
}

export async function deleteProvisionedThroughput(
  context: BedrockContext,
  arn: string,
): Promise<void> {
  await context
    .bedrock()
    .send(new DeleteProvisionedModelThroughputCommand({ provisionedModelId: arn }));
}

export async function getProvisionedThroughputTags(
  context: BedrockContext,
  arn: string,
): Promise<TagMap> {
  return getResourceTags(context.bedrock(), arn);
}

export async function setProvisionedThroughputTags(
  context: BedrockContext,
  arn: string,
  input: SaveTagsInput,
): Promise<void> {
  await saveResourceTags(context.bedrock(), arn, input);
}
