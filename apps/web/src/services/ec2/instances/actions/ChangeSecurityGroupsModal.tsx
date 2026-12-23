import FormField from '@cloudscape-design/components/form-field';
import { useState } from 'react';

import { useNotifications, useReportError } from '../../../../shell/notifications';
import { SecurityGroupMultiselect } from '../../components/SecurityGroupMultiselect';
import type { Ec2QueryArea } from '../../ec2-query-keys';
import { instancesApi } from '../instances-api';
import { useUpdateInstance } from '../instances-queries';
import type { InstanceSummary } from '../instances-types';
import { InstanceSettingModal } from './InstanceSettingModal';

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
  const { notify } = useNotifications();
  const reportError = useReportError();
  const [loadedGroupIds] = useState(() => instance.securityGroups.map((group) => group.groupId));
  const [groupIds, setGroupIds] = useState(loadedGroupIds);
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const update = useUpdateInstance(
    (ids: string[]) => instancesApi.setSecurityGroups(instance.instanceId, ids, loadedGroupIds),
    UPDATED_AREAS,
  );
  const isEmpty = groupIds.length === 0;

  function submit(): void {
    setHasSubmitted(true);
    if (isEmpty) return;
    update.mutate(groupIds, {
      onSuccess: () => {
        notify({
          type: 'success',
          content: `Successfully changed security groups for ${instance.instanceId}`,
        });
        onDismiss();
      },
      onError: (error) => reportError(error, 'Failed to change security groups'),
    });
  }

  return (
    <InstanceSettingModal
      header="Change security groups"
      instanceId={instance.instanceId}
      size="large"
      loading={update.isPending}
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
