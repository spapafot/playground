import {
  AttachInstancesCommand,
  type AutoScalingClient,
  DetachInstancesCommand,
  EnterStandbyCommand,
  ExitStandbyCommand,
  SetInstanceProtectionCommand,
} from '@aws-sdk/client-auto-scaling';
import { describeGroup } from './group-lookup.js';

const STANDBY_STATE = 'Standby';

/** Instances that leave the count of the group, for good or in standby. */
export interface LeavingInstancesInput {
  instanceIds: string[];
  /** false: the group launches a replacement for each instance. */
  decrementDesiredCapacity: boolean;
}

/** The instance actions of a group: attach, detach, standby and scale-in protection. */
export function createGroupInstancesService(getClient: () => AutoScalingClient) {
  /** Raises the desired capacity by the number of instances. */
  async function attachInstances(groupName: string, instanceIds: string[]): Promise<void> {
    await getClient().send(
      new AttachInstancesCommand({ AutoScalingGroupName: groupName, InstanceIds: instanceIds }),
    );
  }

  /**
   * An instance in standby no longer counts in the desired capacity. Lowering it once more would
   * make the group terminate another instance, so standby instances leave in a call of their own.
   */
  async function detachInstances(groupName: string, input: LeavingInstancesInput): Promise<void> {
    const client = getClient();
    const group = await describeGroup(client, groupName);
    const standbyIds = new Set(
      (group.Instances ?? [])
        .filter((instance) => instance.LifecycleState === STANDBY_STATE)
        .map((instance) => instance.InstanceId),
    );
    // The counted ones first: only they can be refused for the minimum size of the group
    const calls = [
      {
        instanceIds: input.instanceIds.filter((instanceId) => !standbyIds.has(instanceId)),
        decrement: input.decrementDesiredCapacity,
      },
      {
        instanceIds: input.instanceIds.filter((instanceId) => standbyIds.has(instanceId)),
        decrement: false,
      },
    ];
    for (const { instanceIds, decrement } of calls) {
      if (instanceIds.length === 0) continue;
      await client.send(
        new DetachInstancesCommand({
          AutoScalingGroupName: groupName,
          InstanceIds: instanceIds,
          ShouldDecrementDesiredCapacity: decrement,
        }),
      );
    }
  }

  async function enterStandby(groupName: string, input: LeavingInstancesInput): Promise<void> {
    await getClient().send(
      new EnterStandbyCommand({
        AutoScalingGroupName: groupName,
        InstanceIds: input.instanceIds,
        ShouldDecrementDesiredCapacity: input.decrementDesiredCapacity,
      }),
    );
  }

  async function exitStandby(groupName: string, instanceIds: string[]): Promise<void> {
    await getClient().send(
      new ExitStandbyCommand({ AutoScalingGroupName: groupName, InstanceIds: instanceIds }),
    );
  }

  async function setScaleInProtection(
    groupName: string,
    instanceIds: string[],
    isProtected: boolean,
  ): Promise<void> {
    await getClient().send(
      new SetInstanceProtectionCommand({
        AutoScalingGroupName: groupName,
        InstanceIds: instanceIds,
        ProtectedFromScaleIn: isProtected,
      }),
    );
  }

  return { attachInstances, detachInstances, enterStandby, exitStandby, setScaleInProtection };
}
