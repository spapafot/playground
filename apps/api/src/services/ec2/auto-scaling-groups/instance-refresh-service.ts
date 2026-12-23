import {
  type AutoScalingClient,
  CancelInstanceRefreshCommand,
  type InstanceRefresh,
  paginateDescribeInstanceRefreshes,
  RollbackInstanceRefreshCommand,
  StartInstanceRefreshCommand,
} from '@aws-sdk/client-auto-scaling';
import { toIsoTime } from '../ec2-mappers.js';
import { describeGroup } from './group-lookup.js';
import { type LaunchTemplateChoice, launchTemplateParameters } from './mixed-instances.js';

const ROLLING_STRATEGY = 'Rolling';

export interface InstanceRefreshSummary {
  instanceRefreshId: string;
  /** Pending, InProgress, Successful, Failed, Cancelling, Cancelled, RollbackInProgress, ... */
  status: string | null;
  statusReason: string | null;
  startTime: string | null;
  endTime: string | null;
  percentageComplete: number | null;
  instancesToUpdate: number | null;
  minHealthyPercentage: number | null;
  maxHealthyPercentage: number | null;
  instanceWarmup: number | null;
  skipMatching: boolean;
  autoRollback: boolean;
  /** The version the refresh was started with; null for the one of the group. */
  launchTemplateVersion: string | null;
}

export interface StartInstanceRefreshInput {
  minHealthyPercentage: number;
  maxHealthyPercentage: number;
  /** Left out, the default warmup or the grace period of the group applies. */
  instanceWarmup?: number;
  skipMatching: boolean;
  autoRollback: boolean;
  /** Also becomes the launch template of the group. */
  launchTemplate?: LaunchTemplateChoice;
}

export function toInstanceRefreshSummary(refresh: InstanceRefresh): InstanceRefreshSummary {
  const preferences = refresh.Preferences ?? {};
  const desired = refresh.DesiredConfiguration;
  const launchTemplate =
    desired?.MixedInstancesPolicy?.LaunchTemplate?.LaunchTemplateSpecification ??
    desired?.LaunchTemplate;
  return {
    instanceRefreshId: refresh.InstanceRefreshId ?? '',
    status: refresh.Status ?? null,
    statusReason: refresh.StatusReason ?? null,
    startTime: toIsoTime(refresh.StartTime),
    endTime: toIsoTime(refresh.EndTime),
    percentageComplete: refresh.PercentageComplete ?? null,
    instancesToUpdate: refresh.InstancesToUpdate ?? null,
    minHealthyPercentage: preferences.MinHealthyPercentage ?? null,
    maxHealthyPercentage: preferences.MaxHealthyPercentage ?? null,
    instanceWarmup: preferences.InstanceWarmup ?? null,
    skipMatching: preferences.SkipMatching ?? false,
    autoRollback: preferences.AutoRollback ?? false,
    launchTemplateVersion: launchTemplate?.Version ?? null,
  };
}

export function createInstanceRefreshService(getClient: () => AutoScalingClient) {
  async function listInstanceRefreshes(groupName: string): Promise<InstanceRefreshSummary[]> {
    const refreshes: InstanceRefreshSummary[] = [];
    const pages = paginateDescribeInstanceRefreshes(
      { client: getClient() },
      { AutoScalingGroupName: groupName },
    );
    for await (const page of pages) {
      refreshes.push(...(page.InstanceRefreshes ?? []).map(toInstanceRefreshSummary));
    }
    return refreshes;
  }

  async function startInstanceRefresh(
    groupName: string,
    input: StartInstanceRefreshInput,
  ): Promise<string> {
    const response = await getClient().send(
      new StartInstanceRefreshCommand({
        AutoScalingGroupName: groupName,
        Strategy: ROLLING_STRATEGY,
        DesiredConfiguration:
          input.launchTemplate &&
          launchTemplateParameters(
            await describeGroup(getClient(), groupName),
            input.launchTemplate,
          ),
        Preferences: {
          MinHealthyPercentage: input.minHealthyPercentage,
          MaxHealthyPercentage: input.maxHealthyPercentage,
          InstanceWarmup: input.instanceWarmup,
          SkipMatching: input.skipMatching,
          AutoRollback: input.autoRollback,
        },
      }),
    );
    return response.InstanceRefreshId ?? '';
  }

  async function cancelInstanceRefresh(groupName: string): Promise<void> {
    await getClient().send(new CancelInstanceRefreshCommand({ AutoScalingGroupName: groupName }));
  }

  async function rollBackInstanceRefresh(groupName: string): Promise<void> {
    await getClient().send(new RollbackInstanceRefreshCommand({ AutoScalingGroupName: groupName }));
  }

  return {
    listInstanceRefreshes,
    startInstanceRefresh,
    cancelInstanceRefresh,
    rollBackInstanceRefresh,
  };
}
