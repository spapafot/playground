import { DeleteResourceModal } from '../../../../components/DeleteResourceModal';
import { useDeleteBuildWorkflow } from '../safeguards-queries';
import type { BuildWorkflow } from '../safeguards-types';

interface DeleteBuildModalProps {
  policyId: string;
  /** In the state that the page shows: a build that changed since is not deleted. */
  build: BuildWorkflow;
  onDismiss: () => void;
  onDeleted?: () => void;
}

/** Built without a capture. Mount it only while it is open. */
export function DeleteBuildModal({ policyId, build, onDismiss, onDeleted }: DeleteBuildModalProps) {
  const deletion = useDeleteBuildWorkflow(policyId);
  return (
    <DeleteResourceModal
      resourceType="build"
      name={build.id}
      deletion={deletion}
      variables={build}
      onDismiss={onDismiss}
      onDeleted={onDeleted}
    >
      Its results are lost. The policy keeps its working draft and its versions.
    </DeleteResourceModal>
  );
}
