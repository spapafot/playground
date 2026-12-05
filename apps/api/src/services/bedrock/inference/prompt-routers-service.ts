import {
  CreatePromptRouterCommand,
  DeletePromptRouterCommand,
  GetPromptRouterCommand,
  type GetPromptRouterResponse,
  ListPromptRoutersCommand,
  type PromptRouterSummary,
} from '@aws-sdk/client-bedrock';
import type { BedrockContext } from '../bedrock-context.js';
import { toIsoString } from './inference-format.js';

/** The API's names: "default" routers come with Bedrock, "custom" ones are configured. */
export const PROMPT_ROUTER_TYPES = ['default', 'custom'] as const;
export type PromptRouterTypeFilter = (typeof PROMPT_ROUTER_TYPES)[number];

export interface PromptRouterDto {
  arn: string;
  name: string;
  description: string | null;
  status: string | null;
  /** default or custom. */
  type: string | null;
  /** The inference profile (or model) ARNs the router chooses between. */
  modelArns: string[];
  fallbackModelArn: string | null;
  /** Percent, a multiple of 5 from 0 to 100. */
  responseQualityDifference: number | null;
  createdAt: string | null;
  updatedAt: string | null;
}

export interface CreatePromptRouterInput {
  name: string;
  description?: string;
  modelArns: string[];
  fallbackModelArn: string;
  responseQualityDifference: number;
}

type PromptRouterShape = PromptRouterSummary | GetPromptRouterResponse;

export function toPromptRouterDto(router: PromptRouterShape): PromptRouterDto {
  return {
    arn: router.promptRouterArn ?? '',
    name: router.promptRouterName ?? '',
    description: router.description ?? null,
    status: router.status ?? null,
    type: router.type ?? null,
    modelArns: (router.models ?? []).flatMap((model) => (model.modelArn ? [model.modelArn] : [])),
    fallbackModelArn: router.fallbackModel?.modelArn ?? null,
    responseQualityDifference: router.routingCriteria?.responseQualityDifference ?? null,
    createdAt: toIsoString(router.createdAt),
    updatedAt: toIsoString(router.updatedAt),
  };
}

export async function listPromptRouters(
  context: BedrockContext,
  type: PromptRouterTypeFilter,
): Promise<PromptRouterDto[]> {
  const routers: PromptRouterDto[] = [];
  let nextToken: string | undefined;
  do {
    const response = await context
      .bedrock()
      .send(new ListPromptRoutersCommand({ type, nextToken }));
    routers.push(...(response.promptRouterSummaries ?? []).map(toPromptRouterDto));
    nextToken = response.nextToken;
  } while (nextToken);
  return routers;
}

export async function getPromptRouter(
  context: BedrockContext,
  arn: string,
): Promise<PromptRouterDto> {
  const response = await context
    .bedrock()
    .send(new GetPromptRouterCommand({ promptRouterArn: arn }));
  return toPromptRouterDto(response);
}

/** The emulator refuses tags on routers, so none are sent. */
export async function createPromptRouter(
  context: BedrockContext,
  input: CreatePromptRouterInput,
): Promise<PromptRouterDto> {
  const response = await context.bedrock().send(
    new CreatePromptRouterCommand({
      promptRouterName: input.name,
      description: input.description,
      models: input.modelArns.map((modelArn) => ({ modelArn })),
      fallbackModel: { modelArn: input.fallbackModelArn },
      routingCriteria: { responseQualityDifference: input.responseQualityDifference },
    }),
  );
  return getPromptRouter(context, response.promptRouterArn ?? '');
}

/** Default routers cannot be deleted (the emulator answers 400). */
export async function deletePromptRouter(context: BedrockContext, arn: string): Promise<void> {
  await context.bedrock().send(new DeletePromptRouterCommand({ promptRouterArn: arn }));
}
