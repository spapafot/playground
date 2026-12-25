import { ManageTagsModal, type TagMap } from '../components/ManageTagsModal';
import { useSetMetricStreamTags } from './metric-streams-queries';

interface ManageMetricStreamTagsModalProps {
  streamName: string;
  tags: TagMap;
  onDismiss: () => void;
}

/** Mount it only while it is open. */
export function ManageMetricStreamTagsModal({
  streamName,
  tags,
  onDismiss,
}: ManageMetricStreamTagsModalProps) {
  return (
    <ManageTagsModal
      resourceType="metric stream"
      tags={tags}
      mutation={useSetMetricStreamTags(streamName)}
      successMessage={`Tags for metric stream ${streamName} were updated.`}
      onDismiss={onDismiss}
    />
  );
}
