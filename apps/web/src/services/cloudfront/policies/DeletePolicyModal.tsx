import { DeleteResourceModal } from '../../../components/DeleteResourceModal';
import type { PolicyKind } from '../cloudfront-types';
import { POLICY_KINDS } from './policy-kinds';
import { useDeletePolicy } from './policy-queries';

interface DeletePolicyModalProps {
  kind: PolicyKind;
  id: string;
  name: string;
  onDismiss: () => void;
  onDeleted?: () => void;
}

export function DeletePolicyModal({ kind, id, name, ...callbacks }: DeletePolicyModalProps) {
  const deletion = useDeletePolicy(kind);
  return (
    <DeleteResourceModal
      resourceType={POLICY_KINDS[kind].label}
      name={name}
      deletion={deletion}
      variables={id}
      {...callbacks}
    />
  );
}
