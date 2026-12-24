import { ManageTagsModal, type TagMap } from '../components/ManageTagsModal';
import { useSetAlarmTags } from './alarms-queries';

interface ManageAlarmTagsModalProps {
  alarmName: string;
  tags: TagMap;
  onDismiss: () => void;
}

/** Mount it only while it is open. */
export function ManageAlarmTagsModal({ alarmName, tags, onDismiss }: ManageAlarmTagsModalProps) {
  return (
    <ManageTagsModal
      resourceType="alarm"
      tags={tags}
      mutation={useSetAlarmTags(alarmName)}
      successMessage={`Tags for alarm ${alarmName} updated successfully.`}
      onDismiss={onDismiss}
    />
  );
}
