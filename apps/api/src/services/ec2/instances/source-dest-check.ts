import {
  type EC2Client,
  ModifyInstanceAttributeCommand,
  ModifyNetworkInterfaceAttributeCommand,
} from '@aws-sdk/client-ec2';

import { withReportedRollback } from '../../shared/reported-rollback.js';

interface PrimaryInterface {
  instanceId: string;
  networkInterfaceId: string;
  /** The value of the network interface before the change. */
  isEnabled: boolean;
}

/**
 * Sets the source/destination check of an instance and of its primary network interface. On AWS
 * that is one value, the one of the interface. The emulator keeps two, and a change of one leaves
 * the other as it was.
 */
export async function setPrimarySourceDestCheck(
  client: EC2Client,
  { instanceId, networkInterfaceId, isEnabled }: PrimaryInterface,
  enabled: boolean,
): Promise<void> {
  const setOnInterface = (value: boolean) =>
    client.send(
      new ModifyNetworkInterfaceAttributeCommand({
        NetworkInterfaceId: networkInterfaceId,
        SourceDestCheck: { Value: value },
      }),
    );
  await withReportedRollback(
    `The source/destination check of ${networkInterfaceId} is now ${enabled ? 'on' : 'off'}.`,
    async (onFailure) => {
      await setOnInterface(enabled);
      onFailure(() => setOnInterface(isEnabled));
      await client.send(
        new ModifyInstanceAttributeCommand({
          InstanceId: instanceId,
          SourceDestCheck: { Value: enabled },
        }),
      );
    },
  );
}
