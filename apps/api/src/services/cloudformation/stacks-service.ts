import {
  CancelUpdateStackCommand,
  type Capability,
  type CloudFormationClient,
  ContinueUpdateRollbackCommand,
  CreateStackCommand,
  DeleteStackCommand,
  DescribeStacksCommand,
  GetStackPolicyCommand,
  type Parameter,
  paginateDescribeEvents,
  paginateListStackResources,
  paginateListStacks,
  RollbackStackCommand,
  type Stack,
  type Tag,
  UpdateStackCommand,
  UpdateTerminationProtectionCommand,
} from '@aws-sdk/client-cloudformation';
import { assertLoadedPolicy, assertLoadedState } from '../shared/loaded-state.js';
import { readEach } from '../shared/read-each.js';
import {
  isRepeatedRequestError,
  stackNotFoundError,
  withMissingStack,
} from './cloudformation-errors.js';
import {
  type RollbackTriggerDto,
  type StackDto,
  type StackEventDto,
  type StackResourceDto,
  type StackSummaryDto,
  toStack,
  toStackEvent,
  toStackResource,
  toStackSummary,
} from './stack-mappers.js';
import { type TemplateInput, toAwsTemplate } from './template-source.js';

const DELETE_COMPLETE = 'DELETE_COMPLETE';
/** The statuses of a resource that does not exist. */
const ABSENT_STATUSES = new Set([DELETE_COMPLETE, 'CREATE_FAILED']);
/** Enough for some hundred resources. The newest events come first. */
const MAX_EVENTS = 2000;
/** The reason of the event that begins an operation. */
const OPERATION_START_REASON = 'User Initiated';

export interface ParameterInput {
  key: string;
  /** Without a value, the parameter keeps the one that the stack has. */
  value?: string | undefined;
}

export interface RollbackConfigurationInput {
  monitoringTimeInMinutes: number | null;
  triggers: RollbackTriggerDto[];
}

/** What a new stack, an update and a change set have in common. */
export interface StackSettings {
  template: TemplateInput;
  parameters: ParameterInput[];
  tags: Record<string, string>;
  capabilities: Capability[];
  roleArn?: string | undefined;
  notificationArns: string[];
  rollbackConfiguration: RollbackConfigurationInput;
  disableRollback: boolean;
  /** Makes a second request with the same token start nothing new. */
  clientRequestToken: string;
}

export interface CreateStackInput extends StackSettings {
  name: string;
  retainExceptOnCreate: boolean;
  stackPolicy?: string | undefined;
  timeoutInMinutes?: number | undefined;
  terminationProtection: boolean;
}

/** The state of the stack that the page showed. */
export interface LoadedStackState {
  status: string;
  updatedTime: string | null;
}

export interface UpdateStackInput extends StackSettings {
  retainExceptOnCreate: boolean;
  stackPolicy?: string | undefined;
  /** With the policy that the page showed, when the update brings another one. */
  loaded: LoadedStackState & { stackPolicy?: string | null | undefined };
}

export interface DeleteStackInput {
  /** Resources to leave behind. CloudFormation takes them only after a delete that failed. */
  retainResources?: string[] | undefined;
  force?: boolean | undefined;
  clientRequestToken: string;
}

export interface StackEventsDto {
  events: StackEventDto[];
  /** There are older events than the ones here. */
  hasOlderEvents: boolean;
}

export interface StartedOperationDto {
  id: string;
}

function toAwsTags(tags: Record<string, string>): Tag[] {
  return Object.entries(tags).map(([Key, Value]) => ({ Key, Value }));
}

function toAwsParameters(parameters: readonly ParameterInput[]): Parameter[] {
  return parameters.map(({ key, value }) =>
    value === undefined
      ? { ParameterKey: key, UsePreviousValue: true }
      : { ParameterKey: key, ParameterValue: value },
  );
}

/** Lists are always sent, also empty ones: CloudFormation keeps what a request leaves out. */
export function toAwsSettings(settings: StackSettings) {
  const { monitoringTimeInMinutes, triggers } = settings.rollbackConfiguration;
  return {
    ...toAwsTemplate(settings.template),
    Parameters: toAwsParameters(settings.parameters),
    Tags: toAwsTags(settings.tags),
    Capabilities: settings.capabilities,
    RoleARN: settings.roleArn,
    NotificationARNs: settings.notificationArns,
    RollbackConfiguration: {
      MonitoringTimeInMinutes: monitoringTimeInMinutes ?? 0,
      RollbackTriggers: triggers.map(({ arn, type }) => ({ Arn: arn, Type: type })),
    },
  };
}

/**
 * The emulator answers the events of the stack itself before those of its resources. Many events
 * have the same time, and of these the one that began the operation is the oldest.
 */
function sortNewestFirst(events: readonly StackEventDto[]): StackEventDto[] {
  const isStart = ({ statusReason }: StackEventDto) => statusReason === OPERATION_START_REASON;
  return [...events].sort(
    (first, second) =>
      (second.timestamp ?? '').localeCompare(first.timestamp ?? '') ||
      Number(isStart(first)) - Number(isStart(second)),
  );
}

export function assertLoadedStack(stack: Stack, loaded: LoadedStackState): void {
  const { name, status, updatedTime } = toStack(stack);
  assertLoadedState(
    `The stack ${name}`,
    { status: loaded.status, updatedTime: loaded.updatedTime },
    { status, updatedTime },
  );
}

export function createStacksService(getClient: () => CloudFormationClient) {
  /** A deleted stack is found by its ID, but not by its name. */
  async function describeStack(stackId: string): Promise<Stack> {
    const { Stacks: stacks = [] } = await withMissingStack(() =>
      getClient().send(new DescribeStacksCommand({ StackName: stackId })),
    );
    const [stack] = stacks;
    if (!stack) throw stackNotFoundError(`Stack ${stackId} does not exist`);
    return stack;
  }

  async function listStacks(): Promise<StackSummaryDto[]> {
    const stacks: StackSummaryDto[] = [];
    for await (const page of paginateListStacks({ client: getClient() }, {})) {
      stacks.push(...(page.StackSummaries ?? []).map(toStackSummary));
    }
    return stacks;
  }

  /** The stacks that hold a resource of a type, not one that was deleted or never came to be. */
  async function listStacksWith(resourceType: string): Promise<StackSummaryDto[]> {
    const stacks = (await listStacks()).filter(({ status }) => status !== DELETE_COMPLETE);
    const matches = await readEach(stacks, async ({ id }) =>
      (await listResources(id)).some(
        ({ type, status }) => type === resourceType && !ABSENT_STATUSES.has(status),
      ),
    );
    return stacks.filter((_stack, index) => matches[index]);
  }

  async function countStacks(): Promise<number> {
    const stacks = await listStacks();
    return stacks.filter((stack) => stack.status !== DELETE_COMPLETE && !stack.parentId).length;
  }

  async function getStack(stackId: string): Promise<StackDto> {
    return toStack(await describeStack(stackId));
  }

  async function getStackPolicy(stackId: string): Promise<string | null> {
    const response = await withMissingStack(() =>
      getClient().send(new GetStackPolicyCommand({ StackName: stackId })),
    );
    return response.StackPolicyBody ?? null;
  }

  async function listEvents(stackId: string): Promise<StackEventsDto> {
    return withMissingStack(async () => {
      const events: StackEventDto[] = [];
      for await (const page of paginateDescribeEvents(
        { client: getClient() },
        { StackName: stackId },
      )) {
        events.push(...(page.OperationEvents ?? []).map(toStackEvent));
        if (events.length >= MAX_EVENTS) {
          const hasOlderEvents = events.length > MAX_EVENTS || page.NextToken !== undefined;
          return { events: sortNewestFirst(events.slice(0, MAX_EVENTS)), hasOlderEvents };
        }
      }
      return { events: sortNewestFirst(events), hasOlderEvents: false };
    });
  }

  async function listResources(stackId: string): Promise<StackResourceDto[]> {
    return withMissingStack(async () => {
      const resources: StackResourceDto[] = [];
      for await (const page of paginateListStackResources(
        { client: getClient() },
        { StackName: stackId },
      )) {
        resources.push(...(page.StackResourceSummaries ?? []).map(toStackResource));
      }
      return resources;
    });
  }

  async function createStack(input: CreateStackInput): Promise<StartedOperationDto> {
    const response = await getClient().send(
      new CreateStackCommand({
        ...toAwsSettings(input),
        StackName: input.name,
        DisableRollback: input.disableRollback,
        RetainExceptOnCreate: input.retainExceptOnCreate,
        StackPolicyBody: input.stackPolicy,
        TimeoutInMinutes: input.timeoutInMinutes,
        EnableTerminationProtection: input.terminationProtection,
        ClientRequestToken: input.clientRequestToken,
      }),
    );
    return { id: response.StackId ?? '' };
  }

  async function updateStack(
    stackId: string,
    input: UpdateStackInput,
  ): Promise<StartedOperationDto> {
    assertLoadedStack(await describeStack(stackId), input.loaded);
    if (input.stackPolicy !== undefined) {
      // A new policy does not change the time of the last update
      assertLoadedPolicy(
        'The stack policy',
        input.loaded.stackPolicy,
        await getStackPolicy(stackId),
      );
    }
    try {
      await withMissingStack(() =>
        getClient().send(
          new UpdateStackCommand({
            ...toAwsSettings(input),
            StackName: stackId,
            DisableRollback: input.disableRollback,
            RetainExceptOnCreate: input.retainExceptOnCreate,
            StackPolicyBody: input.stackPolicy,
            ClientRequestToken: input.clientRequestToken,
          }),
        ),
      );
    } catch (error) {
      if (!isRepeatedRequestError(error)) throw error;
    }
    return { id: stackId };
  }

  async function deleteStack(stackId: string, input: DeleteStackInput): Promise<void> {
    await withMissingStack(() =>
      getClient().send(
        new DeleteStackCommand({
          StackName: stackId,
          RetainResources: input.retainResources,
          DeletionMode: input.force ? 'FORCE_DELETE_STACK' : undefined,
          ClientRequestToken: input.clientRequestToken,
        }),
      ),
    );
  }

  async function setTerminationProtection(stackId: string, enabled: boolean): Promise<void> {
    await withMissingStack(() =>
      getClient().send(
        new UpdateTerminationProtectionCommand({
          StackName: stackId,
          EnableTerminationProtection: enabled,
        }),
      ),
    );
  }

  async function cancelUpdate(stackId: string, clientRequestToken: string): Promise<void> {
    await withMissingStack(() =>
      getClient().send(
        new CancelUpdateStackCommand({
          StackName: stackId,
          ClientRequestToken: clientRequestToken,
        }),
      ),
    );
  }

  async function continueUpdateRollback(
    stackId: string,
    input: { resourcesToSkip: string[]; clientRequestToken: string },
  ): Promise<void> {
    await withMissingStack(() =>
      getClient().send(
        new ContinueUpdateRollbackCommand({
          StackName: stackId,
          ResourcesToSkip: input.resourcesToSkip.length > 0 ? input.resourcesToSkip : undefined,
          ClientRequestToken: input.clientRequestToken,
        }),
      ),
    );
  }

  /** For a stack that failed with "Disable rollback". */
  async function rollbackStack(stackId: string, clientRequestToken: string): Promise<void> {
    await withMissingStack(() =>
      getClient().send(
        new RollbackStackCommand({ StackName: stackId, ClientRequestToken: clientRequestToken }),
      ),
    );
  }

  return {
    cancelUpdate,
    continueUpdateRollback,
    countStacks,
    createStack,
    deleteStack,
    describeStack,
    getStack,
    getStackPolicy,
    listEvents,
    listResources,
    listStacks,
    listStacksWith,
    rollbackStack,
    setTerminationProtection,
    updateStack,
  };
}

export type StacksService = ReturnType<typeof createStacksService>;
