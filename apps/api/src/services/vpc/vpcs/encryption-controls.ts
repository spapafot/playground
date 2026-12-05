import {
  CreateVpcEncryptionControlCommand,
  DeleteVpcEncryptionControlCommand,
  DescribeVpcEncryptionControlsCommand,
  type EC2Client,
  ModifyVpcEncryptionControlCommand,
  type VpcEncryptionControl,
} from '@aws-sdk/client-ec2';

/** "None" creates no control; the console's other two tiles. */
export const ENCRYPTION_CONTROL_CHOICES = ['none', 'monitor', 'enforce'] as const;
export type EncryptionControlChoice = (typeof ENCRYPTION_CONTROL_CHOICES)[number];

const DELETED_STATE = 'deleted';

/**
 * The encryption controls of some VPCs, or of all. DescribeVpcs has no encryption fields on the
 * emulator, so the VPC pages read the controls here. A control stays listed after its VPC is
 * deleted, so callers match controls to the VPCs they list.
 */
export async function listEncryptionControls(
  client: EC2Client,
  vpcIds?: readonly string[],
): Promise<VpcEncryptionControl[]> {
  const controls: VpcEncryptionControl[] = [];
  let nextToken: string | undefined;
  do {
    const output = await client.send(
      new DescribeVpcEncryptionControlsCommand({
        VpcIds: vpcIds ? [...vpcIds] : undefined,
        NextToken: nextToken,
      }),
    );
    controls.push(...(output.VpcEncryptionControls ?? []));
    nextToken = output.NextToken;
  } while (nextToken);
  return controls.filter((control) => control.State !== DELETED_STATE);
}

/** Creates the control (Monitor) and switches it to Enforce when asked; returns its ID. */
export async function createEncryptionControl(
  client: EC2Client,
  vpcId: string,
  mode: Exclude<EncryptionControlChoice, 'none'>,
): Promise<string> {
  const output = await client.send(new CreateVpcEncryptionControlCommand({ VpcId: vpcId }));
  const controlId = output.VpcEncryptionControl?.VpcEncryptionControlId ?? '';
  if (mode === 'enforce') {
    await client.send(
      new ModifyVpcEncryptionControlCommand({ VpcEncryptionControlId: controlId, Mode: 'enforce' }),
    );
  }
  return controlId;
}

/** Deletes the VPC's controls; run before DeleteVpc, which would leave them listed. */
export async function deleteEncryptionControls(client: EC2Client, vpcId: string): Promise<void> {
  const controls = await listEncryptionControls(client, [vpcId]);
  for (const control of controls) {
    await client.send(
      new DeleteVpcEncryptionControlCommand({
        VpcEncryptionControlId: control.VpcEncryptionControlId,
      }),
    );
  }
}
