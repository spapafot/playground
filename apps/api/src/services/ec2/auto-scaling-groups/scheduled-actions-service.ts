import {
  type AutoScalingClient,
  DeleteScheduledActionCommand,
  DescribeScheduledActionsCommand,
  paginateDescribeScheduledActions,
  PutScheduledUpdateGroupActionCommand,
  type ScheduledUpdateGroupAction,
} from '@aws-sdk/client-auto-scaling';
import { toIsoTime } from '../ec2-mappers.js';
import { AutoScalingRequestError } from './group-lookup.js';

export interface ScheduledActionSummary {
  name: string;
  minSize: number | null;
  maxSize: number | null;
  desiredCapacity: number | null;
  /** A cron expression; null for an action that runs once. */
  recurrence: string | null;
  timeZone: string | null;
  startTime: string | null;
  endTime: string | null;
}

export interface ScheduledActionInput {
  name: string;
  minSize?: number;
  maxSize?: number;
  desiredCapacity?: number;
  recurrence?: string;
  timeZone?: string;
  startTime?: string;
  endTime?: string;
}

export function toScheduledActionSummary(
  action: ScheduledUpdateGroupAction,
): ScheduledActionSummary {
  return {
    name: action.ScheduledActionName ?? '',
    minSize: action.MinSize ?? null,
    maxSize: action.MaxSize ?? null,
    desiredCapacity: action.DesiredCapacity ?? null,
    recurrence: action.Recurrence ?? null,
    timeZone: action.TimeZone ?? null,
    startTime: toIsoTime(action.StartTime),
    endTime: toIsoTime(action.EndTime),
  };
}

function toDate(text: string | undefined): Date | undefined {
  return text === undefined ? undefined : new Date(text);
}

export function createScheduledActionsService(getClient: () => AutoScalingClient) {
  async function listScheduledActions(groupName: string): Promise<ScheduledActionSummary[]> {
    const actions: ScheduledActionSummary[] = [];
    const pages = paginateDescribeScheduledActions(
      { client: getClient() },
      { AutoScalingGroupName: groupName },
    );
    for await (const page of pages) {
      actions.push(...(page.ScheduledUpdateGroupActions ?? []).map(toScheduledActionSummary));
    }
    return actions;
  }

  async function exists(groupName: string, name: string): Promise<boolean> {
    const response = await getClient().send(
      new DescribeScheduledActionsCommand({
        AutoScalingGroupName: groupName,
        ScheduledActionNames: [name],
      }),
    );
    return (response.ScheduledUpdateGroupActions ?? []).length > 0;
  }

  async function put(groupName: string, input: ScheduledActionInput): Promise<void> {
    await getClient().send(
      new PutScheduledUpdateGroupActionCommand({
        AutoScalingGroupName: groupName,
        ScheduledActionName: input.name,
        MinSize: input.minSize,
        MaxSize: input.maxSize,
        DesiredCapacity: input.desiredCapacity,
        Recurrence: input.recurrence,
        TimeZone: input.timeZone,
        StartTime: toDate(input.startTime),
        EndTime: toDate(input.endTime),
      }),
    );
  }

  /** The call overwrites an action of the same name, so creating checks first. */
  async function createScheduledAction(
    groupName: string,
    input: ScheduledActionInput,
  ): Promise<void> {
    if (await exists(groupName, input.name)) {
      throw new AutoScalingRequestError(
        'AlreadyExistsFault',
        `The group already has a scheduled action named ${input.name}.`,
      );
    }
    await put(groupName, input);
  }

  /** The new settings replace the old ones: the emulator clears what is left out. */
  async function updateScheduledAction(
    groupName: string,
    input: ScheduledActionInput,
  ): Promise<void> {
    if (!(await exists(groupName, input.name))) {
      throw new AutoScalingRequestError(
        'ScheduledActionNotFound',
        `The scheduled action ${input.name} does not exist.`,
      );
    }
    await put(groupName, input);
  }

  async function deleteScheduledAction(groupName: string, name: string): Promise<void> {
    await getClient().send(
      new DeleteScheduledActionCommand({
        AutoScalingGroupName: groupName,
        ScheduledActionName: name,
      }),
    );
  }

  return {
    listScheduledActions,
    createScheduledAction,
    updateScheduledAction,
    deleteScheduledAction,
  };
}
