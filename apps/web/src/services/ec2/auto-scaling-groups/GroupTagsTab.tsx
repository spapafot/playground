import Button from '@cloudscape-design/components/button';
import Header from '@cloudscape-design/components/header';
import Table from '@cloudscape-design/components/table';
import { useState } from 'react';

import { EmptyState } from '../../../components/EmptyState';
import { FormModal } from '../../../components/FormModal';
import { MISSING_VALUE } from '../ec2-format';
import { autoScalingGroupsApi } from './auto-scaling-groups-api';
import type { AutoScalingGroupSummary, AutoScalingGroupTag } from './auto-scaling-groups-types';
import { GroupTagsEditor } from './GroupTagsEditor';
import { useGroupDialogChange } from './use-group-change';
import { validateWizardTags } from './wizard/asg-wizard-model';

interface EditGroupTagsModalProps {
  group: AutoScalingGroupSummary;
  onDismiss: () => void;
}

function EditGroupTagsModal({ group, onDismiss }: EditGroupTagsModalProps) {
  const [tags, setTags] = useState<AutoScalingGroupTag[]>(group.tags);
  const [isSubmitted, setIsSubmitted] = useState(false);
  const {
    save,
    isSaving,
    error: saveError,
  } = useGroupDialogChange({
    change: (input: AutoScalingGroupTag[]) => autoScalingGroupsApi.setTags(group.name, input),
    success: `Successfully updated the tags of Auto Scaling group ${group.name}.`,
    failure: `Failed to update the tags of Auto Scaling group ${group.name}`,
    onDone: onDismiss,
  });
  const errors = validateWizardTags(tags);
  const isValid = [...errors.keys, ...errors.values].every((error) => error === null);

  function submit(): void {
    setIsSubmitted(true);
    if (isValid) save(tags.map((tag) => ({ ...tag, key: tag.key.trim() })));
  }

  return (
    <FormModal
      header="Edit tags"
      size="large"
      saveLabel="Update"
      saving={isSaving}
      error={saveError}
      onSave={submit}
      onDismiss={onDismiss}
    >
      <GroupTagsEditor
        tags={tags}
        errors={isSubmitted ? errors : { keys: [], values: [] }}
        onChange={setTags}
      />
    </FormModal>
  );
}

export function GroupTagsTab({ group }: { group: AutoScalingGroupSummary }) {
  const [isEditing, setIsEditing] = useState(false);
  return (
    <>
      <Table
        items={group.tags}
        trackBy="key"
        header={
          <Header
            counter={`(${group.tags.length})`}
            description="A new tag reaches only the instances that the group launches from now on."
            actions={<Button onClick={() => setIsEditing(true)}>Edit</Button>}
          >
            Tags
          </Header>
        }
        columnDefinitions={[
          { id: 'key', header: 'Key', cell: (tag) => tag.key, isRowHeader: true },
          { id: 'value', header: 'Value', cell: (tag) => tag.value || MISSING_VALUE },
          {
            id: 'propagateAtLaunch',
            header: 'Tag new instances',
            cell: (tag) => (tag.propagateAtLaunch ? 'Yes' : 'No'),
          },
        ]}
        empty={
          <EmptyState
            title="No tags"
            description="There are no tags associated with this Auto Scaling group."
          />
        }
      />
      {isEditing && <EditGroupTagsModal group={group} onDismiss={() => setIsEditing(false)} />}
    </>
  );
}
