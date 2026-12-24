import FormField from '@cloudscape-design/components/form-field';
import Select from '@cloudscape-design/components/select';
import { useState } from 'react';

import { useNotifications } from '../../../shell/notifications';
import { lookupStatusProps } from '../components/network-select-status';
import { toVpcOption } from '../components/VpcSelect';
import { ActionModal } from '../network-interfaces/ActionModal';
import type { VpcSummary } from '../shared/ec2-shared-types';
import { useVpcs } from '../shared/network-queries';
import { useChangeVpcAssociation } from './security-groups-queries';
import type { SecurityGroupSummary, VpcAssociation } from './security-group-types';

export type VpcAssociationChange = 'associate' | 'disassociate';

const CHANGE_TEXT: Record<
  VpcAssociationChange,
  { header: string; description: string; empty: string; started: string; preposition: string }
> = {
  associate: {
    header: 'Associate VPC',
    description: 'The default VPC and the VPC of the security group cannot be associated.',
    empty: 'No other VPCs to associate',
    started: 'Started associating',
    preposition: 'with',
  },
  disassociate: {
    header: 'Disassociate VPC',
    description: 'Network interfaces in the VPC must not use the security group any more.',
    empty: 'No associated VPCs',
    started: 'Started disassociating',
    preposition: 'from',
  },
};

function canChoose(
  vpc: VpcSummary,
  change: VpcAssociationChange,
  group: SecurityGroupSummary,
  associations: readonly VpcAssociation[],
): boolean {
  const isAssociated = associations.some((association) => association.vpcId === vpc.vpcId);
  if (change === 'disassociate') return isAssociated;
  return !isAssociated && !vpc.isDefault && vpc.vpcId !== group.vpcId;
}

interface VpcAssociationModalProps {
  group: SecurityGroupSummary;
  change: VpcAssociationChange;
  associations: readonly VpcAssociation[];
  onDismiss: () => void;
}

/** "Associate VPC" and "Disassociate VPC"; mount it only while it is open. */
export function VpcAssociationModal({
  group,
  change,
  associations,
  onDismiss,
}: VpcAssociationModalProps) {
  const { notify } = useNotifications();
  const vpcs = useVpcs();
  const changeAssociation = useChangeVpcAssociation(group.groupId, change);
  const [chosenVpcId, setChosenVpcId] = useState<string | null>(null);
  const text = CHANGE_TEXT[change];
  const options = (vpcs.data ?? [])
    .filter((vpc) => canChoose(vpc, change, group, associations))
    .map(toVpcOption);
  // With one VPC to choose from there is nothing to decide
  const vpcId = chosenVpcId ?? (options.length === 1 ? (options[0]?.value ?? null) : null);

  function save(): void {
    if (!vpcId) return;
    changeAssociation.mutate(vpcId, {
      onSuccess: () => {
        notify({
          type: 'success',
          content: `${text.started} ${vpcId} ${text.preposition} security group ${group.groupId}`,
        });
        onDismiss();
      },
    });
  }

  return (
    <ActionModal
      header={text.header}
      confirmLabel={text.header}
      loading={changeAssociation.isPending}
      confirmDisabled={!vpcId}
      error={changeAssociation.error}
      onConfirm={save}
      onDismiss={onDismiss}
    >
      <FormField label="VPC ID" description={text.description} controlId="association-vpc">
        <Select
          controlId="association-vpc"
          placeholder="Select a VPC"
          filteringType="auto"
          empty={text.empty}
          options={options}
          selectedOption={options.find((option) => option.value === vpcId) ?? null}
          onChange={({ detail }) => setChosenVpcId(detail.selectedOption.value ?? null)}
          {...lookupStatusProps(vpcs, 'Loading VPCs')}
        />
      </FormField>
    </ActionModal>
  );
}
