import FormField from '@cloudscape-design/components/form-field';
import { useState } from 'react';

import { SecurityGroupMultiselect } from '../../components/SecurityGroupMultiselect';
import type { Ec2QueryArea } from '../../ec2-query-keys';
import { instancesApi } from '../instances-api';
import type { InstanceSummary } from '../instances-types';
import { InstanceSettingModal } from './InstanceSettingModal';
import { useSaveSetting } from './SettingModals';

const UPDATED_AREAS: readonly Ec2QueryArea[] = [
  'instances',
  'network-interfaces',
  'security-groups',
];

interface ChangeSecurityGroupsModalProps {
  instance: InstanceSummary;
  onDismiss: () => void;
}

export function ChangeSecurityGroupsModal({ instance, onDismiss }: ChangeSecurityGroupsModalProps) {
  const [loadedGroupIds] = useState(() => instance.securityGroups.map((group) => group.groupId));
  const [groupIds, setGroupIds] = useState(loadedGroupIds);
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const save = useSaveSetting(
    (ids: string[]) => instancesApi.setSecurityGroups(instance.instanceId, ids, loadedGroupIds),
    {
      success: `Successfully changed security groups for ${instance.instanceId}`,
      failure: 'Failed to change security groups',
    },
    onDismiss,
    UPDATED_AREAS,
  );
  const isEmpty = groupIds.length === 0;

  function submit(): void {
    setHasSubmitted(true);
    if (!isEmpty) save.submit(groupIds);
  }

  return (
    <InstanceSettingModal
      header="Change security groups"
      instanceId={instance.instanceId}
      size="large"
      loading={save.isPending}
      error={save.error}
      onSubmit={submit}
      onDismiss={onDismiss}
    >
      <FormField
        label="Associated security groups"
        description={`Security groups of ${instance.vpcId ?? 'the instance VPC'}. They apply to the primary network interface.`}
        errorText={hasSubmitted && isEmpty ? 'Choose at least one security group.' : null}
        controlId="instance-security-groups"
      >
        <SecurityGroupMultiselect
          controlId="instance-security-groups"
          vpcId={instance.vpcId ?? undefined}
          includeAssociated
          selectedGroupIds={groupIds}
          invalid={hasSubmitted && isEmpty}
          onChange={setGroupIds}
        />
      </FormField>
    </InstanceSettingModal>
  );
}
