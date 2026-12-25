import FormField from '@cloudscape-design/components/form-field';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import { saveFailure } from '../../../api/use-loaded-state';
import { FormModal } from '../../../components/FormModal';
import { useNotifications } from '../../../shell/notifications';
import { SecurityGroupMultiselect } from '../../ec2/components/SecurityGroupMultiselect';
import { SubnetSelect } from '../../ec2/components/SubnetSelect';
import { VpcSelect } from '../../ec2/components/VpcSelect';
import { isSameContent } from '../shared/is-same-content';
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
      size="large"
      header="Create mount target"
      saveLabel="Create mount target"
      error={saveFailure(createMountTarget.error, 'Failed to create mount target')}
      saving={createMountTarget.isPending}
      onSave={create}
      onDismiss={onDismiss}
    >
      <SpaceBetween size="l">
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
      </SpaceBetween>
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
  // Kept as it was: the API adds and removes only what differs from it
  const [loaded] = useState(mountTarget.securityGroupIds);
  const [groupIds, setGroupIds] = useState(loaded);

  function save(): void {
    if (groupIds.length === 0) return;
    if (isSameContent([...groupIds].sort(), [...loaded].sort())) {
      onDismiss();
      return;
    }
    setSecurityGroups.mutate(
      { securityGroupIds: groupIds, loaded },
      {
        onSuccess: () => {
          notify({
            type: 'success',
            content: `Successfully edited mount target "${mountTarget.id}"`,
          });
          onDismiss();
        },
      },
    );
  }

  return (
    <FormModal
      size="large"
      header="Edit mount target"
      error={saveFailure(setSecurityGroups.error, 'Failed to edit mount target')}
      saving={setSecurityGroups.isPending}
      onSave={save}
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
