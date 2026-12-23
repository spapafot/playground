import {
  type AutoScalingClient,
  DeleteLifecycleHookCommand,
  DeleteWarmPoolCommand,
  DescribeLifecycleHooksCommand,
  DescribeWarmPoolCommand,
  type Instance,
  type LifecycleHook,
  PutLifecycleHookCommand,
  PutWarmPoolCommand,
} from '@aws-sdk/client-auto-scaling';
import { AutoScalingRequestError } from './group-lookup.js';

/** What a warm pool without its own prepared capacity takes: the maximum size of the group. */
const GROUP_MAX_SIZE = -1;

export const LIFECYCLE_TRANSITIONS = [
  'autoscaling:EC2_INSTANCE_LAUNCHING',
  'autoscaling:EC2_INSTANCE_TERMINATING',
] as const;

export const WARM_POOL_STATES = ['Stopped', 'Running', 'Hibernated'] as const;

export interface LifecycleHookSummary {
  name: string;
  transition: string | null;
  heartbeatTimeout: number | null;
  /** CONTINUE or ABANDON, what happens when the timeout ends. */
  defaultResult: string | null;
  notificationMetadata: string | null;
}

export interface LifecycleHookInput {
  name: string;
  transition: (typeof LIFECYCLE_TRANSITIONS)[number];
  heartbeatTimeout: number;
  defaultResult: 'CONTINUE' | 'ABANDON';
  notificationMetadata?: string;
}

export interface WarmPoolSummary {
  minSize: number;
  /** null: the maximum size of the group. */
  maxPreparedCapacity: number | null;
  poolState: string | null;
  reuseOnScaleIn: boolean;
  /** PendingDelete while the pool goes away. */
  status: string | null;
  instances: Array<{
    instanceId: string;
    lifecycleState: string | null;
    availabilityZone: string | null;
    instanceType: string | null;
  }>;
}

export interface WarmPoolInput {
  minSize: number;
  maxPreparedCapacity?: number;
  poolState: (typeof WARM_POOL_STATES)[number];
  reuseOnScaleIn: boolean;
}

export function toLifecycleHookSummary(hook: LifecycleHook): LifecycleHookSummary {
  return {
    name: hook.LifecycleHookName ?? '',
    transition: hook.LifecycleTransition ?? null,
    heartbeatTimeout: hook.HeartbeatTimeout ?? null,
    defaultResult: hook.DefaultResult ?? null,
    notificationMetadata: hook.NotificationMetadata ?? null,
  };
}

/** Lifecycle hooks and the warm pool of a group. */
export function createLifecycleService(getClient: () => AutoScalingClient) {
  async function listLifecycleHooks(groupName: string): Promise<LifecycleHookSummary[]> {
    const response = await getClient().send(
      new DescribeLifecycleHooksCommand({ AutoScalingGroupName: groupName }),
    );
    return (response.LifecycleHooks ?? []).map(toLifecycleHookSummary);
  }

  async function putLifecycleHook(groupName: string, input: LifecycleHookInput): Promise<void> {
    await getClient().send(
      new PutLifecycleHookCommand({
        AutoScalingGroupName: groupName,
        LifecycleHookName: input.name,
        LifecycleTransition: input.transition,
        HeartbeatTimeout: input.heartbeatTimeout,
        DefaultResult: input.defaultResult,
        NotificationMetadata: input.notificationMetadata,
      }),
    );
  }

  async function hasLifecycleHook(groupName: string, name: string): Promise<boolean> {
    return (await listLifecycleHooks(groupName)).some((hook) => hook.name === name);
  }

  /** The call overwrites a hook of the same name, so creating checks first. */
  async function createLifecycleHook(groupName: string, input: LifecycleHookInput): Promise<void> {
    if (await hasLifecycleHook(groupName, input.name)) {
      throw new AutoScalingRequestError(
        'AlreadyExistsFault',
        `The group already has a lifecycle hook named ${input.name}.`,
      );
    }
    await putLifecycleHook(groupName, input);
  }

  async function updateLifecycleHook(groupName: string, input: LifecycleHookInput): Promise<void> {
    if (!(await hasLifecycleHook(groupName, input.name))) {
      throw new AutoScalingRequestError(
        'LifecycleHookNotFound',
        `The lifecycle hook ${input.name} does not exist.`,
      );
    }
    await putLifecycleHook(groupName, input);
  }

  async function deleteLifecycleHook(groupName: string, name: string): Promise<void> {
    await getClient().send(
      new DeleteLifecycleHookCommand({ AutoScalingGroupName: groupName, LifecycleHookName: name }),
    );
  }

  /** null for a group without a warm pool. */
  async function getWarmPool(groupName: string): Promise<WarmPoolSummary | null> {
    const instances: Instance[] = [];
    let configuration;
    let nextToken: string | undefined;
    do {
      const response = await getClient().send(
        new DescribeWarmPoolCommand({ AutoScalingGroupName: groupName, NextToken: nextToken }),
      );
      configuration = response.WarmPoolConfiguration;
      instances.push(...(response.Instances ?? []));
      nextToken = response.NextToken;
    } while (nextToken);
    if (!configuration) return null;
    const maxPrepared = configuration.MaxGroupPreparedCapacity;
    return {
      minSize: configuration.MinSize ?? 0,
      maxPreparedCapacity:
        maxPrepared === undefined || maxPrepared === GROUP_MAX_SIZE ? null : maxPrepared,
      poolState: configuration.PoolState ?? null,
      reuseOnScaleIn: configuration.InstanceReusePolicy?.ReuseOnScaleIn ?? false,
      status: configuration.Status ?? null,
      instances: instances.map((instance) => ({
        instanceId: instance.InstanceId ?? '',
        lifecycleState: instance.LifecycleState ?? null,
        availabilityZone: instance.AvailabilityZone ?? null,
        instanceType: instance.InstanceType ?? null,
      })),
    };
  }

  async function setWarmPool(groupName: string, input: WarmPoolInput): Promise<void> {
    await getClient().send(
      new PutWarmPoolCommand({
        AutoScalingGroupName: groupName,
        MinSize: input.minSize,
        MaxGroupPreparedCapacity: input.maxPreparedCapacity ?? GROUP_MAX_SIZE,
        PoolState: input.poolState,
        InstanceReusePolicy: { ReuseOnScaleIn: input.reuseOnScaleIn },
      }),
    );
  }

  /** ForceDelete also terminates the instances of the pool; without it a filled pool stays. */
  async function deleteWarmPool(groupName: string): Promise<void> {
    await getClient().send(
      new DeleteWarmPoolCommand({ AutoScalingGroupName: groupName, ForceDelete: true }),
    );
  }

  return {
    listLifecycleHooks,
    createLifecycleHook,
    updateLifecycleHook,
    deleteLifecycleHook,
    getWarmPool,
    setWarmPool,
    deleteWarmPool,
  };
}
