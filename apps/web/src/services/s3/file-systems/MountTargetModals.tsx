import FormField from '@cloudscape-design/components/form-field';
import { useState } from 'react';

import { useNotifications } from '../../../shell/notifications';
import { SecurityGroupMultiselect } from '../../ec2/components/SecurityGroupMultiselect';
import { SubnetSelect } from '../../ec2/components/SubnetSelect';
import { VpcSelect } from '../../ec2/components/VpcSelect';
import { FormModal } from '../shared/FormModal';
import { useCreateMountTarget, useSetMountTargetSecurityGroups } from './file-systems-queries';
import type { MountTarget } from './file-systems-types';

export function CreateMountTargetModal({
  fileSystemId,
  currentVpcId,
  onDismiss,
}: {
  fileSystemId: string;
  /** The VPC of the mount targets the file system already has. */
  currentVpcId: string | null;
  onDismiss: () => void;
}) {
  const { notify } = useNotifications();
  const createMountTarget = useCreateMountTarget(fileSystemId);
  const [vpcId, setVpcId] = useState(currentVpcId);
  const [subnetId, setSubnetId] = useState<string | null>(null);
  const [securityGroupIds, setSecurityGroupIds] = useState<string[]>([]);
  const [isSubmitted, setIsSubmitted] = useState(false);

  function changeVpc(nextVpcId: string): void {
    setVpcId(nextVpcId);
    setSubnetId(null);
    setSecurityGroupIds([]);
  }

  function create(): void {
    setIsSubmitted(true);
    if (!subnetId) return;
    createMountTarget.mutate(
      { subnetId, ...(securityGroupIds.length > 0 ? { securityGroupIds } : {}) },
      {
        onSuccess: ({ id }) => {
          notify({ type: 'success', content: `Successfully created mount target "${id}"` });
          onDismiss();
        },
      },
    );
  }

  return (
    <FormModal
      title="Create mount target"
      submitLabel="Create mount target"
      errorHeader="Failed to create mount target"
      error={createMountTarget.error}
      isSubmitting={createMountTarget.isPending}
      onSubmit={create}
      onDismiss={onDismiss}
    >
      <FormField label="Virtual Private Cloud (VPC)">
        <VpcSelect selectedVpcId={vpcId} onChange={changeVpc} selectDefault />
      </FormField>
      <FormField
        label="Subnet ID"
        constraintText="A file system has at most one mount target in each Availability Zone."
        errorText={isSubmitted && !subnetId ? 'Choose a subnet.' : undefined}
      >
        <SubnetSelect
          vpcId={vpcId ?? undefined}
          selectedSubnetId={subnetId}
          onChange={setSubnetId}
        />
      </FormField>
      <FormField
        label={
          <span>
            Security groups - <i>optional</i>
          </span>
        }
        constraintText="The default security group of the VPC when none is chosen."
      >
        <SecurityGroupMultiselect
          vpcId={vpcId ?? undefined}
          selectedGroupIds={securityGroupIds}
          onChange={setSecurityGroupIds}
        />
      </FormField>
    </FormModal>
  );
}

export function EditMountTargetModal({
  fileSystemId,
  mountTarget,
  onDismiss,
}: {
  fileSystemId: string;
  mountTarget: MountTarget;
  onDismiss: () => void;
}) {
  const { notify } = useNotifications();
  const setSecurityGroups = useSetMountTargetSecurityGroups(fileSystemId, mountTarget.id);
  const [groupIds, setGroupIds] = useState(mountTarget.securityGroupIds);

  function save(): void {
    if (groupIds.length === 0) return;
    setSecurityGroups.mutate(groupIds, {
      onSuccess: () => {
        notify({
          type: 'success',
          content: `Successfully edited mount target "${mountTarget.id}"`,
        });
        onDismiss();
      },
    });
  }

  return (
    <FormModal
      title="Edit mount target"
      errorHeader="Failed to edit mount target"
      error={setSecurityGroups.error}
      isSubmitting={setSecurityGroups.isPending}
      onSubmit={save}
      onDismiss={onDismiss}
    >
      <FormField
        label="Security groups"
        description={`The security groups of ${mountTarget.id}. They must allow inbound NFS traffic on TCP port 2049.`}
        errorText={groupIds.length === 0 ? 'Choose at least one security group.' : undefined}
      >
        <SecurityGroupMultiselect
          vpcId={mountTarget.vpcId ?? undefined}
          selectedGroupIds={groupIds}
          onChange={setGroupIds}
        />
      </FormField>
    </FormModal>
  );
}
