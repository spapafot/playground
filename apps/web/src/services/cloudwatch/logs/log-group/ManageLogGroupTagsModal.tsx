import { ManageTagsModal } from '../../components/ManageTagsModal';
import { useSetLogGroupTags } from '../logs-queries';
import type { LogGroupDetail } from '../logs-types';

interface ManageLogGroupTagsModalProps {
  logGroup: LogGroupDetail;
  onDismiss: () => void;
}

/** Mount it only while it is open. */
export function ManageLogGroupTagsModal({ logGroup, onDismiss }: ManageLogGroupTagsModalProps) {
  return (
    <ManageTagsModal
      resourceType="log group"
      tags={logGroup.tags}
      mutation={useSetLogGroupTags(logGroup.name)}
      successMessage={`Tags for log group ${logGroup.name} updated successfully.`}
      onDismiss={onDismiss}
    />
  );
}
