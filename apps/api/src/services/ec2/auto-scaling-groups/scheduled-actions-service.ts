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

type ScheduledActionSettings = Omit<ScheduledActionInput, 'name'>;

/** Only what is present changes; null clears a setting. */
export type ScheduledActionChanges = {
  [Setting in keyof ScheduledActionSettings]?: ScheduledActionSettings[Setting] | null;
};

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

function toDate(text: string | null | undefined): Date | undefined {
  return text ? new Date(text) : undefined;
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

  async function find(groupName: string, name: string): Promise<ScheduledActionSummary | null> {
    const response = await getClient().send(
      new DescribeScheduledActionsCommand({
        AutoScalingGroupName: groupName,
        ScheduledActionNames: [name],
      }),
    );
    const [action] = response.ScheduledUpdateGroupActions ?? [];
    return action ? toScheduledActionSummary(action) : null;
  }

  async function put(
    groupName: string,
    input: ScheduledActionChanges & { name: string },
  ): Promise<void> {
    await getClient().send(
      new PutScheduledUpdateGroupActionCommand({
        AutoScalingGroupName: groupName,
        ScheduledActionName: input.name,
        MinSize: input.minSize ?? undefined,
        MaxSize: input.maxSize ?? undefined,
        DesiredCapacity: input.desiredCapacity ?? undefined,
        Recurrence: input.recurrence ?? undefined,
        TimeZone: input.timeZone ?? undefined,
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
    if (await find(groupName, input.name)) {
      throw new AutoScalingRequestError(
        'AlreadyExistsFault',
        `The group already has a scheduled action named ${input.name}.`,
      );
    }
    await put(groupName, input);
  }

  /** The call clears every setting that it leaves out, so the current ones are sent along. */
  async function updateScheduledAction(
    groupName: string,
    name: string,
    changes: ScheduledActionChanges,
  ): Promise<void> {
    const current = await find(groupName, name);
    if (!current) {
      throw new AutoScalingRequestError(
        'ScheduledActionNotFound',
        `The scheduled action ${name} does not exist.`,
      );
    }
    const next = { ...current, ...changes };
    if (!next.recurrence && !next.startTime) {
      throw new AutoScalingRequestError(
        'ValidationError',
        'An action that runs once needs a start time.',
      );
    }
    await put(groupName, next);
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
