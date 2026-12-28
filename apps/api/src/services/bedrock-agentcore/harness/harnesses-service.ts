import {
  CreateHarnessCommand,
  DeleteHarnessCommand,
  GetBrowserCommand,
  GetCodeInterpreterCommand,
  GetGatewayCommand,
  GetHarnessCommand,
  type Harness,
  type HarnessEnvironmentProvider,
  type HarnessEnvironmentProviderRequest,
  type HarnessMemoryConfiguration,
  type HarnessModelConfiguration,
  type HarnessSummary,
  type HarnessTool,
  type HarnessToolConfiguration,
  ListHarnessesCommand,
  UpdateHarnessCommand,
} from '@aws-sdk/client-bedrock-agentcore-control';
import { assertLoadedState } from '../../shared/loaded-state.js';
import type { AgentCoreContext } from '../agentcore-context.js';
import {
  type NetworkInput,
  toNetworkConfiguration,
  toVpcDto,
  type VpcDto,
} from '../shared/network.js';
import {
  type HarnessHookDto,
  type HarnessSkillDto,
  toHook,
  toHookDto,
  toSkill,
  toSkillDto,
} from './harness-extensions.js';

export interface HarnessSummaryDto {
  id: string;
  arn: string;
  name: string;
  version: string | null;
  status: string | null;
  createdAt: string | null;
  updatedAt: string | null;
}

export type HarnessModelProvider = 'BEDROCK' | 'OPENAI' | 'GEMINI' | 'LITELLM';

export interface HarnessModelDto {
  provider: HarnessModelProvider;
  modelId: string;
}

/** Of a model of Amazon Bedrock; null and empty when the harness leaves them to the model. */
export interface HarnessInferenceDto {
  temperature: number | null;
  topP: number | null;
  maxTokens: number | null;
  additionalParams: Record<string, unknown>;
}

export interface HarnessToolDto {
  /** Names the tool in an update: its type with the ID or the name that sets it apart. */
  key: string;
  type: string;
  name: string | null;
  /** The browser, code interpreter or gateway; null for the built-in one. */
  arn: string | null;
}

export type HarnessMemoryDto =
  | { type: 'MANAGED'; arn: string | null }
  | { type: 'EXISTING'; arn: string }
  | { type: 'DISABLED'; arn: null };

export interface HarnessDto extends HarnessSummaryDto {
  roleArn: string | null;
  /** Null when the harness has no model of its own; each request must then name one. */
  model: HarnessModelDto | null;
  inference: HarnessInferenceDto;
  systemPrompt: string;
  tools: HarnessToolDto[];
  /** The names of the tools the agent may use; "*" for every tool. */
  allowedTools: string[];
  skills: HarnessSkillDto[];
  hooks: HarnessHookDto[];
  memory: HarnessMemoryDto | null;
  networkMode: string | null;
  /** Set in network mode VPC. */
  vpc: VpcDto | null;
  maxIterations: number | null;
  maxTokens: number | null;
  timeoutSeconds: number | null;
  truncationStrategy: string | null;
  failureReason: string | null;
}

const FLOAT_DIGITS = 6;

/** The tools that a form can add. */
export const ADDABLE_TOOL_TYPES = [
  'agentcore_browser',
  'agentcore_code_interpreter',
  'agentcore_gateway',
] as const;
export type AddableToolType = (typeof ADDABLE_TOOL_TYPES)[number];

/** `id` names a browser, code interpreter or gateway of yours; without it, the built-in tool. */
export interface HarnessToolInput {
  type: AddableToolType;
  id?: string;
}

export type HarnessMemoryInput =
  { type: 'MANAGED' } | { type: 'EXISTING'; arn: string } | { type: 'DISABLED' };

export interface CreateHarnessInput {
  name: string;
  roleArn: string;
  modelId: string;
  systemPrompt?: string;
  tools: HarnessToolInput[];
  skills: HarnessSkillDto[];
  hooks: HarnessHookDto[];
  memory: HarnessMemoryInput;
  network: NetworkInput;
  maxIterations?: number;
  maxTokens?: number;
  timeoutSeconds?: number;
}

export interface HarnessToolChanges {
  add: HarnessToolInput[];
  /** Keys of tools. */
  remove: string[];
}

/** Only what the user changed. The harness keeps every other setting. */
export interface UpdateHarnessInput {
  roleArn?: string;
  modelId?: string;
  systemPrompt?: string;
  tools?: HarnessToolChanges;
  /** The whole list. */
  skills?: HarnessSkillDto[];
  /** The whole list. */
  hooks?: HarnessHookDto[];
  memory?: HarnessMemoryInput;
  network?: NetworkInput;
  maxIterations?: number;
  maxTokens?: number;
  timeoutSeconds?: number;
  /** The settings that the page was opened with, as the harness route answers them. */
  loaded?: {
    model?: unknown;
    systemPrompt?: string;
    skills?: unknown;
    hooks?: unknown;
    memory?: unknown;
    /** The network mode with the VPC. */
    network?: unknown;
  };
}

function toHarnessSummaryDto(harness: Harness | HarnessSummary): HarnessSummaryDto {
  return {
    id: harness.harnessId ?? '',
    arn: harness.arn ?? '',
    name: harness.harnessName ?? '',
    version: harness.harnessVersion ?? null,
    status: harness.status ?? null,
    createdAt: harness.createdAt?.toISOString() ?? null,
    updatedAt: harness.updatedAt?.toISOString() ?? null,
  };
}

function toModelDto(model: HarnessModelConfiguration | undefined): HarnessModelDto | null {
  if (!model) return null;
  const candidates: [HarnessModelProvider, string | undefined][] = [
    ['BEDROCK', model.bedrockModelConfig?.modelId],
    ['OPENAI', model.openAiModelConfig?.modelId],
    ['GEMINI', model.geminiModelConfig?.modelId],
    ['LITELLM', model.liteLlmModelConfig?.modelId],
  ];
  const chosen = candidates.find(([, modelId]) => modelId !== undefined);
  return chosen ? { provider: chosen[0], modelId: chosen[1] ?? '' } : null;
}

/** The service keeps 32-bit numbers, so it answers 0.4 as 0.4000000059604645. */
function toShortNumber(value: number | undefined): number | null {
  return value === undefined ? null : Number(value.toPrecision(FLOAT_DIGITS));
}

function toInferenceDto(model: HarnessModelConfiguration | undefined): HarnessInferenceDto {
  const { temperature, topP, maxTokens, additionalParams } = model?.bedrockModelConfig ?? {};
  return {
    temperature: toShortNumber(temperature),
    topP: toShortNumber(topP),
    maxTokens: maxTokens ?? null,
    additionalParams: (additionalParams ?? {}) as Record<string, unknown>,
  };
}

function toolArn({ config }: HarnessTool): string | undefined {
  return (
    config?.agentCoreBrowser?.browserArn ??
    config?.agentCoreCodeInterpreter?.codeInterpreterArn ??
    config?.agentCoreGateway?.gatewayArn
  );
}

/** A custom tool is told apart by its name, or by its URL when it has none. */
function toolKey(tool: HarnessTool): string {
  const isBuiltInType = (ADDABLE_TOOL_TYPES as readonly string[]).includes(tool.type ?? '');
  const identity = isBuiltInType
    ? toolArn(tool)?.split('/').at(-1)
    : (tool.name ?? tool.config?.remoteMcp?.url);
  return `${tool.type}:${identity ?? ''}`;
}

function toToolDto(tool: HarnessTool): HarnessToolDto {
  return {
    key: toolKey(tool),
    type: tool.type ?? '',
    name: tool.name ?? null,
    arn: toolArn(tool) ?? null,
  };
}

function toMemoryDto(memory: HarnessMemoryConfiguration | undefined): HarnessMemoryDto | null {
  if (memory?.managedMemoryConfiguration) {
    return { type: 'MANAGED', arn: memory.managedMemoryConfiguration.arn ?? null };
  }
  if (memory?.agentCoreMemoryConfiguration) {
    return { type: 'EXISTING', arn: memory.agentCoreMemoryConfiguration.arn ?? '' };
  }
  return memory?.disabled ? { type: 'DISABLED', arn: null } : null;
}

export function toHarnessDto(harness: Harness): HarnessDto {
  const network = harness.environment?.agentCoreRuntimeEnvironment?.networkConfiguration;
  return {
    ...toHarnessSummaryDto(harness),
    roleArn: harness.executionRoleArn ?? null,
    model: toModelDto(harness.model),
    inference: toInferenceDto(harness.model),
    systemPrompt: (harness.systemPrompt ?? []).map((block) => block.text ?? '').join('\n\n'),
    tools: (harness.tools ?? []).map(toToolDto),
    allowedTools: harness.allowedTools ?? [],
    skills: (harness.skills ?? []).map(toSkillDto),
    hooks: (harness.hooks ?? []).map(toHookDto),
    memory: toMemoryDto(harness.memory),
    networkMode: network?.networkMode ?? null,
    vpc: toVpcDto(network),
    maxIterations: harness.maxIterations ?? null,
    maxTokens: harness.maxTokens ?? null,
    timeoutSeconds: harness.timeoutSeconds ?? null,
    truncationStrategy: harness.truncation?.strategy ?? null,
    failureReason: harness.failureReason ?? null,
  };
}

async function toToolConfiguration(
  context: AgentCoreContext,
  type: AddableToolType,
  id: string,
): Promise<HarnessToolConfiguration> {
  const control = context.control();
  switch (type) {
    case 'agentcore_browser': {
      const { browserArn } = await control.send(new GetBrowserCommand({ browserId: id }));
      return { agentCoreBrowser: { browserArn } };
    }
    case 'agentcore_code_interpreter': {
      const { codeInterpreterArn } = await control.send(
        new GetCodeInterpreterCommand({ codeInterpreterId: id }),
      );
      return { agentCoreCodeInterpreter: { codeInterpreterArn } };
    }
    case 'agentcore_gateway': {
      const { gatewayArn } = await control.send(new GetGatewayCommand({ gatewayIdentifier: id }));
      return { agentCoreGateway: { gatewayArn } };
    }
  }
}

/**
 * AWS finds a name for a tool that has none, but the emulator never uses such a tool. So each one
 * is named after its resource ("orders-a1b2c3d4e5") or after the built-in tool.
 */
async function toTool(
  context: AgentCoreContext,
  { type, id }: HarnessToolInput,
): Promise<HarnessTool> {
  if (!id) return { type, name: type.replace('agentcore_', '') };
  return { type, name: id, config: await toToolConfiguration(context, type, id) };
}

function toTools(context: AgentCoreContext, tools: HarnessToolInput[]): Promise<HarnessTool[]> {
  return Promise.all(tools.map((tool) => toTool(context, tool)));
}

/** A tool that was also added elsewhere meanwhile is not added twice. */
export async function withToolChanges(
  context: AgentCoreContext,
  current: HarnessTool[],
  { add, remove }: HarnessToolChanges,
): Promise<HarnessTool[]> {
  const kept = current.filter((tool) => !remove.includes(toolKey(tool)));
  const keptKeys = new Set(kept.map(toolKey));
  const added = await toTools(context, add);
  return [...kept, ...added.filter((tool) => !keptKeys.has(toolKey(tool)))];
}

/** `stored` keeps the actor and the retrieval settings when only the memory is another one. */
function toMemoryConfiguration(
  memory: HarnessMemoryInput,
  stored?: HarnessMemoryConfiguration,
): HarnessMemoryConfiguration {
  switch (memory.type) {
    case 'MANAGED':
      return { managedMemoryConfiguration: stored?.managedMemoryConfiguration ?? {} };
    case 'EXISTING':
      return {
        agentCoreMemoryConfiguration: { ...stored?.agentCoreMemoryConfiguration, arn: memory.arn },
      };
    case 'DISABLED':
      return { disabled: {} };
  }
}

/** The session times and file systems go along: the service resets those that it is not sent. */
function toEnvironment(
  network: NetworkInput,
  stored?: HarnessEnvironmentProvider,
): HarnessEnvironmentProviderRequest {
  const { lifecycleConfiguration, filesystemConfigurations, networkConfiguration } =
    stored?.agentCoreRuntimeEnvironment ?? {};
  return {
    agentCoreRuntimeEnvironment: {
      lifecycleConfiguration,
      filesystemConfigurations,
      networkConfiguration: toNetworkConfiguration(network, networkConfiguration),
    },
  };
}

export function toSystemPrompt(text: string | undefined) {
  if (text === undefined) return undefined;
  return text ? [{ text }] : [];
}

export async function readHarness(context: AgentCoreContext, id: string): Promise<Harness> {
  const { harness } = await context.control().send(new GetHarnessCommand({ harnessId: id }));
  if (!harness) throw new Error(`The service answered no harness for ${id}.`);
  return harness;
}

export async function listHarnesses(context: AgentCoreContext): Promise<HarnessSummaryDto[]> {
  const harnesses: HarnessSummaryDto[] = [];
  let nextToken: string | undefined;
  do {
    const response = await context.control().send(new ListHarnessesCommand({ nextToken }));
    harnesses.push(...(response.harnesses ?? []).map(toHarnessSummaryDto));
    nextToken = response.nextToken;
  } while (nextToken);
  return harnesses;
}

export async function getHarness(context: AgentCoreContext, id: string): Promise<HarnessDto> {
  return toHarnessDto(await readHarness(context, id));
}

/** The ARN of the runtime that the service keeps for the harness; its sessions run there. */
export async function getHarnessRuntimeArn(context: AgentCoreContext, id: string): Promise<string> {
  const { environment } = await readHarness(context, id);
  return environment?.agentCoreRuntimeEnvironment?.agentRuntimeArn ?? '';
}

export async function createHarness(
  context: AgentCoreContext,
  input: CreateHarnessInput,
): Promise<HarnessDto> {
  const { harness } = await context.control().send(
    new CreateHarnessCommand({
      harnessName: input.name,
      executionRoleArn: input.roleArn,
      model: { bedrockModelConfig: { modelId: input.modelId } },
      systemPrompt: toSystemPrompt(input.systemPrompt),
      tools: await toTools(context, input.tools),
      skills: input.skills.map(toSkill),
      hooks: input.hooks.map(toHook),
      memory: toMemoryConfiguration(input.memory),
      environment: toEnvironment(input.network),
      maxIterations: input.maxIterations,
      maxTokens: input.maxTokens,
      timeoutSeconds: input.timeoutSeconds,
    }),
  );
  return toHarnessDto(harness as Harness);
}

/** A setting is refused when it is not the one any more that the page was opened with. */
function assertOpenedHarness(
  { name, model, systemPrompt, skills, hooks, memory, networkMode, vpc }: HarnessDto,
  { loaded, ...input }: UpdateHarnessInput,
): void {
  if (input.modelId) {
    // A model of another provider comes with a key and an address, which would be lost
    assertLoadedState(`The model of harness ${name}`, loaded?.model, model);
  }
  if (input.systemPrompt !== undefined) {
    assertLoadedState(`The system prompt of harness ${name}`, loaded?.systemPrompt, systemPrompt);
  }
  // Also when only the role changes: a new role gets permission to read the skills of the page
  assertLoadedState(`The skills of harness ${name}`, loaded?.skills, skills);
  if (input.hooks) assertLoadedState(`The hooks of harness ${name}`, loaded?.hooks, hooks);
  if (input.memory) assertLoadedState(`The memory of harness ${name}`, loaded?.memory, memory);
  if (input.network) {
    assertLoadedState(`The network of harness ${name}`, loaded?.network, { networkMode, vpc });
  }
}

/** The next version of the harness. The service keeps every setting that is not sent. */
export async function updateHarness(
  context: AgentCoreContext,
  id: string,
  input: UpdateHarnessInput,
): Promise<HarnessDto> {
  const current = await readHarness(context, id);
  assertOpenedHarness(toHarnessDto(current), input);
  const tools = input.tools && (await withToolChanges(context, current.tools ?? [], input.tools));
  const { harness } = await context.control().send(
    new UpdateHarnessCommand({
      harnessId: id,
      executionRoleArn: input.roleArn,
      model: input.modelId
        ? { bedrockModelConfig: { ...current.model?.bedrockModelConfig, modelId: input.modelId } }
        : undefined,
      systemPrompt: toSystemPrompt(input.systemPrompt),
      tools,
      skills: input.skills?.map(toSkill),
      hooks: input.hooks?.map(toHook),
      memory: input.memory && {
        optionalValue: toMemoryConfiguration(input.memory, current.memory),
      },
      environment: input.network && toEnvironment(input.network, current.environment),
      maxIterations: input.maxIterations,
      maxTokens: input.maxTokens,
      timeoutSeconds: input.timeoutSeconds,
    }),
  );
  return toHarnessDto(harness as Harness);
}

/** A memory that the service made for the harness stays, unless it is deleted with it. */
export async function deleteHarness(
  context: AgentCoreContext,
  id: string,
  withManagedMemory: boolean,
): Promise<void> {
  await context
    .control()
    .send(new DeleteHarnessCommand({ harnessId: id, deleteManagedMemory: withManagedMemory }));
}
