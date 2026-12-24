import Button from '@cloudscape-design/components/button';
import FormField from '@cloudscape-design/components/form-field';
import type { TableProps } from '@cloudscape-design/components/table';
import { useState } from 'react';

import { ResourceTable } from '../../../components/ResourceTable';
import { RouterLink } from '../../../components/RouterLink';
import { SecurityGroupMultiselect } from '../../ec2/components/SecurityGroupMultiselect';
import { formatValue } from '../../ec2/ec2-format';
import { ec2Paths } from '../../ec2/ec2-paths';
import { useSecurityGroupOptions } from '../../ec2/shared/network-queries';
import { ActionDialog } from '../components/ActionDialog';
import { COLUMN_WIDTHS } from '../components/column-widths';
import { getGoneReason } from '../components/gone-resource';
import { useGoneSecurityGroupsWarning } from '../components/gone-security-groups';
import { type ListEdit, toListEditInput } from '../components/list-edit';
import { clientVpnApi, type ClientVpnEndpointSummary } from './client-vpn-api';
import { useClientVpnChange } from './client-vpn-queries';

const APPLY = 'Apply security groups';
const CONTROL_ID = 'client-vpn-applied-groups';

interface AppliedGroup {
  groupId: string;
  groupName: string | null;
  description: string | null;
}

const COLUMNS: TableProps.ColumnDefinition<AppliedGroup>[] = [
  {
    id: 'groupId',
    header: 'Security group ID',
    minWidth: COLUMN_WIDTHS.id,
    cell: ({ groupId }) => (
      <RouterLink href={ec2Paths.securityGroup(groupId)}>{groupId}</RouterLink>
    ),
    sortingField: 'groupId',
    isRowHeader: true,
  },
  {
    id: 'groupName',
    header: 'Security group name',
    cell: ({ groupName }) => formatValue(groupName),
    sortingField: 'groupName',
  },
  {
    id: 'description',
    header: 'Description',
    cell: ({ description }) => formatValue(description),
  },
];

interface EndpointProps {
  endpoint: ClientVpnEndpointSummary;
}

function ApplyDialog({ endpoint, onDismiss }: EndpointProps & { onDismiss: () => void }) {
  const { clientVpnEndpointId: id, vpcId } = endpoint;
  const [previousIds] = useState(endpoint.securityGroupIds);
  const [groupIds, setGroupIds] = useState(previousIds);
  const hasError = groupIds.length === 0;
  const goneWarning = useGoneSecurityGroupsWarning(vpcId ?? undefined, groupIds);
  return (
    <ActionDialog
      title={APPLY}
      confirmLabel={APPLY}
      action={useClientVpnChange((edit: ListEdit) => clientVpnApi.applySecurityGroups(id, edit))}
      toInput={() => (hasError ? null : toListEditInput(previousIds, groupIds, (edit) => edit))}
      successText={`The security groups were applied to ${id}.`}
      failureHeader={`Failed to apply the security groups to ${id}`}
      onDismiss={onDismiss}
    >
      {(showErrors) => (
        <FormField
          label="Security group IDs"
          description="These groups replace the current ones on all target networks."
          controlId={CONTROL_ID}
          errorText={showErrors && hasError ? 'Choose at least one security group.' : undefined}
          warningText={goneWarning}
        >
          <SecurityGroupMultiselect
            controlId={CONTROL_ID}
            vpcId={vpcId ?? undefined}
            selectedGroupIds={groupIds}
            invalid={showErrors && hasError}
            onChange={setGroupIds}
          />
        </FormField>
      )}
    </ActionDialog>
  );
}

/** The "Security groups" tab. */
export function SecurityGroupsTab({ endpoint }: EndpointProps) {
  const [isApplying, setIsApplying] = useState(false);
  const groups = useSecurityGroupOptions(endpoint.vpcId ?? undefined);
  const rows = endpoint.securityGroupIds.map((groupId): AppliedGroup => {
    const group = groups.data?.find((candidate) => candidate.groupId === groupId);
    return {
      groupId,
      groupName: group?.groupName ?? null,
      description: group?.description ?? null,
    };
  });
  const disabledReason =
    getGoneReason(endpoint) ??
    (endpoint.vpcId === null ? 'Associate a target network first.' : undefined);
  return (
    <div>
      <ResourceTable
        title="Security groups"
        variant="container"
        query={{
          data: groups.data && rows,
          error: groups.error,
          isPending: groups.isPending,
          isFetching: groups.isFetching,
          refetch: groups.refetch,
        }}
        columnDefinitions={COLUMNS}
        getKey={({ groupId }) => groupId}
        getName={({ groupId }) => groupId}
        getSearchTexts={({ groupId, groupName, description }) =>
          [groupId, groupName, description].filter((text) => text !== null)
        }
        emptyTitle="No security groups"
        emptyDescription="The first target network applies the default security group of its VPC."
        renderActions={() => (
          <Button
            disabled={disabledReason !== undefined}
            disabledReason={disabledReason}
            onClick={() => setIsApplying(true)}
          >
            {APPLY}
          </Button>
        )}
      />
      {isApplying && <ApplyDialog endpoint={endpoint} onDismiss={() => setIsApplying(false)} />}
    </div>
  );
}
