import {
  AttachInstancesCommand,
  type AutoScalingClient,
  DetachInstancesCommand,
  EnterStandbyCommand,
  ExitStandbyCommand,
  SetInstanceProtectionCommand,
} from '@aws-sdk/client-auto-scaling';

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

  async function detachInstances(groupName: string, input: LeavingInstancesInput): Promise<void> {
    await getClient().send(
      new DetachInstancesCommand({
        AutoScalingGroupName: groupName,
        InstanceIds: input.instanceIds,
        ShouldDecrementDesiredCapacity: input.decrementDesiredCapacity,
      }),
    );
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
