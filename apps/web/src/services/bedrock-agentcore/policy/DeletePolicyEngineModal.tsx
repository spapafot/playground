import Alert from '@cloudscape-design/components/alert';
import Box from '@cloudscape-design/components/box';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { DeleteDialog } from '../components/DeleteDialog';
import { useAssociatedGateways, useDeletePolicyEngine, usePolicies } from './policy-queries';
import type { PolicyEngine } from './policy-types';

interface DeletePolicyEngineModalProps {
  engine: Pick<PolicyEngine, 'id' | 'name'>;
  onDismiss: () => void;
  onDeleted?: () => void;
}

function countOf(count: number, one: string, many: string): string {
  return count === 1 ? `1 ${one}` : `${count} ${many}`;
}

/**
 * Says what stands in the way, or what is left behind: the service checks only the policies. It
 * also takes two policy engines of one name, so the dialog shows the ID.
 */
export function DeletePolicyEngineModal({
  engine,
  onDismiss,
  onDeleted,
}: DeletePolicyEngineModalProps) {
  const { id, name } = engine;
  const { data: policies = [] } = usePolicies(id);
  const { data: gateways = [] } = useAssociatedGateways(id);

  return (
    <DeleteDialog
      title={`Delete policy engine ${name}`}
      confirmationText="delete"
      fieldLabel={`Type 'delete' and click Confirm to delete policy engine ${name}`}
      confirmLabel="Confirm"
      deletion={useDeletePolicyEngine()}
      variables={id}
      successText={`Policy engine ${name} was deleted.`}
      failureTitle={`Failed to delete policy engine ${name}`}
      onDismiss={onDismiss}
      onDeleted={onDeleted}
    >
      <SpaceBetween size="m">
        <Box>
          Are you sure you want to delete policy engine <strong>{name}</strong>? Its ID is {id}.
        </Box>
        <Alert type="warning">Once you delete, you cannot restore this policy engine.</Alert>
        {policies.length > 0 && (
          <Box>
            It has {countOf(policies.length, 'policy', 'policies')}. Delete them first: a policy
            engine with policies can&apos;t be deleted.
          </Box>
        )}
        {gateways.length > 0 && (
          <Box>
            {countOf(gateways.length, 'gateway names', 'gateways name')} it and will go on naming
            it: {gateways.map((gateway) => gateway.name).join(', ')}.
          </Box>
        )}
      </SpaceBetween>
    </DeleteDialog>
  );
}
