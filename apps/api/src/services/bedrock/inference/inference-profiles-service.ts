import {
  CreateInferenceProfileCommand,
  DeleteInferenceProfileCommand,
  GetInferenceProfileCommand,
  type GetInferenceProfileResponse,
  type InferenceProfileSummary,
  ListInferenceProfilesCommand,
  ListTagsForResourceCommand,
  TagResourceCommand,
  UntagResourceCommand,
} from '@aws-sdk/client-bedrock';
import type { BedrockContext } from '../bedrock-context.js';
import {
  fromBedrockTags,
  parseBedrockArn,
  toBedrockTags,
  toIsoString,
} from './inference-format.js';

export const INFERENCE_PROFILE_TYPES = ['SYSTEM_DEFINED', 'APPLICATION'] as const;
export type InferenceProfileTypeFilter = (typeof INFERENCE_PROFILE_TYPES)[number];

export interface InferenceProfileModelDto {
  modelArn: string;
  /** The foundation model id from the ARN, for example anthropic.claude-3-haiku-20240307-v1:0. */
  modelId: string;
  /** The Region the ARN names, for example us-west-2. */
  region: string;
}

export interface InferenceProfileDto {
  id: string;
  arn: string;
  name: string;
  description: string | null;
  status: string | null;
  /** SYSTEM_DEFINED or APPLICATION. */
  type: string | null;
  models: InferenceProfileModelDto[];
  createdAt: string | null;
  updatedAt: string | null;
}

export interface CreateInferenceProfileInput {
  name: string;
  description?: string;
  /** A foundation model ARN or an inference profile ARN to copy the model and Regions from. */
  copyFrom: string;
  tags: Record<string, string>;
}

type InferenceProfileShape = InferenceProfileSummary | GetInferenceProfileResponse;

export function toInferenceProfileModelDto(modelArn: string): InferenceProfileModelDto {
  const { region, resourceId } = parseBedrockArn(modelArn);
  return { modelArn, modelId: resourceId, region };
}

export function toInferenceProfileDto(profile: InferenceProfileShape): InferenceProfileDto {
  return {
    id: profile.inferenceProfileId ?? '',
    arn: profile.inferenceProfileArn ?? '',
    name: profile.inferenceProfileName ?? profile.inferenceProfileId ?? '',
    description: profile.description ?? null,
    status: profile.status ?? null,
    type: profile.type ?? null,
    models: (profile.models ?? []).flatMap((model) =>
      model.modelArn ? [toInferenceProfileModelDto(model.modelArn)] : [],
    ),
    createdAt: toIsoString(profile.createdAt),
    updatedAt: toIsoString(profile.updatedAt),
  };
}

export async function listInferenceProfiles(
  context: BedrockContext,
  type: InferenceProfileTypeFilter,
): Promise<InferenceProfileDto[]> {
  const profiles: InferenceProfileDto[] = [];
  let nextToken: string | undefined;
  do {
    const response = await context
      .bedrock()
      .send(new ListInferenceProfilesCommand({ typeEquals: type, nextToken }));
    profiles.push(...(response.inferenceProfileSummaries ?? []).map(toInferenceProfileDto));
    nextToken = response.nextToken;
  } while (nextToken);
  return profiles;
}

/** By profile id or ARN. */
export async function getInferenceProfile(
  context: BedrockContext,
  identifier: string,
): Promise<InferenceProfileDto> {
  const response = await context
    .bedrock()
    .send(new GetInferenceProfileCommand({ inferenceProfileIdentifier: identifier }));
  return toInferenceProfileDto(response);
}

export async function createInferenceProfile(
  context: BedrockContext,
  input: CreateInferenceProfileInput,
): Promise<InferenceProfileDto> {
  const tags = toBedrockTags(input.tags);
  const response = await context.bedrock().send(
    new CreateInferenceProfileCommand({
      inferenceProfileName: input.name,
      description: input.description,
      modelSource: { copyFrom: input.copyFrom },
      tags: tags.length > 0 ? tags : undefined,
    }),
  );
  return getInferenceProfile(context, response.inferenceProfileArn ?? '');
}

export async function deleteInferenceProfile(
  context: BedrockContext,
  identifier: string,
): Promise<void> {
  await context
    .bedrock()
    .send(new DeleteInferenceProfileCommand({ inferenceProfileIdentifier: identifier }));
}

/** The tag operations need the ARN; an id is looked up first. */
async function profileArn(context: BedrockContext, identifier: string): Promise<string> {
  if (identifier.startsWith('arn:')) return identifier;
  return (await getInferenceProfile(context, identifier)).arn;
}

/** Only application profiles have tags; a system profile answers 404. */
export async function listInferenceProfileTags(
  context: BedrockContext,
  identifier: string,
): Promise<Record<string, string>> {
  const resourceARN = await profileArn(context, identifier);
  const response = await context.bedrock().send(new ListTagsForResourceCommand({ resourceARN }));
  return fromBedrockTags(response.tags);
}

/** Replaces the whole tag set: removed keys are untagged, the rest are (re)tagged. */
export async function replaceInferenceProfileTags(
  context: BedrockContext,
  identifier: string,
  tags: Record<string, string>,
): Promise<void> {
  const resourceARN = await profileArn(context, identifier);
  const current = await context.bedrock().send(new ListTagsForResourceCommand({ resourceARN }));
  const removedKeys = Object.keys(fromBedrockTags(current.tags)).filter((key) => !(key in tags));
  if (removedKeys.length > 0) {
    await context.bedrock().send(new UntagResourceCommand({ resourceARN, tagKeys: removedKeys }));
  }
  const newTags = toBedrockTags(tags);
  if (newTags.length > 0) {
    await context.bedrock().send(new TagResourceCommand({ resourceARN, tags: newTags }));
  }
}
