import { DeleteResourceModal } from '../../../components/DeleteResourceModal';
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
  const { data: policies = [] } = usePolicies(engine.id);
  const { data: gateways = [] } = useAssociatedGateways(engine.id);

  return (
    <DeleteResourceModal
      resourceType="policy engine"
      name={engine.name}
      deletion={useDeletePolicyEngine()}
      variables={engine.id}
      onDismiss={onDismiss}
      onDeleted={onDeleted}
    >
      Its ID is {engine.id}.{' '}
      {policies.length > 0 &&
        `It has ${countOf(policies.length, 'policy', 'policies')}. Delete them first: a policy engine with policies can't be deleted. `}
      {gateways.length > 0 &&
        `${countOf(gateways.length, 'gateway names', 'gateways name')} it and will go on naming it: ${gateways.map(({ name }) => name).join(', ')}.`}
    </DeleteResourceModal>
  );
}
