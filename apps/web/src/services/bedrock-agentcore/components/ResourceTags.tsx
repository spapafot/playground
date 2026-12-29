import Button from '@cloudscape-design/components/button';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table from '@cloudscape-design/components/table';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';

import { type ApiError, isNotFound } from '../../../api/client';
import { dialogFailure } from '../../../components/dialog-failure';
import { EmptyState } from '../../../components/EmptyState';
import { FormModal } from '../../../components/FormModal';
import { LoadingState } from '../../../components/LoadingState';
import { ReservedTags } from '../../../components/ReservedTags';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { TagsEditor } from '../../../components/TagsEditor';
import { EMPTY_VALUE } from '../../../config';
import { useNotifications } from '../../../shell/notifications';
import {
  editableTags,
  fromTagMap,
  hasTagChanges,
  toTagMap,
  validateTags,
} from '../../../utils/tags';
import { getResourceTags, saveResourceTags, type TagsChange } from '../agentcore-api';
import { agentCoreKeys, useAgentCoreMutation } from '../agentcore-queries';
import { CollapsibleSection } from './CollapsibleSection';
import { updateFailure } from './update-failure';

interface ResourceTagsProps {
  arn: string;
  /** For example "agent". */
  resourceType: string;
}

type TagMap = Record<string, string>;

function ManageTagsModal({
  arn,
  resourceType,
  tags,
  onDismiss,
}: ResourceTagsProps & {
  tags: TagMap;
  onDismiss: () => void;
}) {
  const { notify } = useNotifications();
  const saveTags = useAgentCoreMutation(
    (change: TagsChange) => saveResourceTags(arn, change),
    () => [agentCoreKeys.tags(arn)],
  );
  const queryClient = useQueryClient();
  // The page reads the tags again meanwhile, and a tag added elsewhere is not one to remove
  const [loaded] = useState(tags);
  const [drafts, setDrafts] = useState(() => fromTagMap(editableTags(tags)));
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const errors = validateTags(drafts);

  function save(): void {
    setHasSubmitted(true);
    if (errors.some((error) => error !== null)) return;
    const edited = toTagMap(drafts);
    if (!hasTagChanges(loaded, edited)) {
      onDismiss();
      return;
    }
    saveTags.mutate(
      { tags: edited, loaded },
      {
        onSuccess: () => {
          notify({ type: 'success', content: 'Tags updated.' });
          onDismiss();
        },
        onError: (error) => {
          if (!isNotFound(error)) return;
          notify(updateFailure(error, `the tags of this ${resourceType}`));
          onDismiss();
          // The page holds the resource under a key of its own, and says then that it is gone
          void queryClient.invalidateQueries({ queryKey: agentCoreKeys.all });
        },
      },
    );
  }

  return (
    <FormModal
      size="large"
      header="Manage tags"
      saving={saveTags.isPending}
      error={dialogFailure(saveTags.error, 'Failed to update tags')}
      onSave={save}
      onDismiss={onDismiss}
    >
      <SpaceBetween size="l">
        <ReservedTags tags={loaded} />
        <TagsEditor tags={drafts} keyErrors={hasSubmitted ? errors : []} onChange={setDrafts} />
      </SpaceBetween>
    </FormModal>
  );
}

/** The tags of any AgentCore resource, with a dialog that edits them. */
export function ResourceTags({
  arn,
  resourceType,
  startsOpen = false,
}: ResourceTagsProps & {
  /** For a tab that shows nothing else. */
  startsOpen?: boolean;
}) {
  const {
    data: tags,
    error,
    refetch,
  } = useQuery<TagMap, ApiError>({
    queryKey: agentCoreKeys.tags(arn),
    queryFn: () => getResourceTags(arn),
  });
  const [isEditing, setIsEditing] = useState(false);

  if (error) {
    return <ResourceErrorAlert error={error} resourceLabel="tags" onRetry={() => void refetch()} />;
  }
  if (!tags) return <LoadingState text="Loading tags" />;
  const rows = fromTagMap(tags);
  return (
    <>
      <CollapsibleSection
        header="Tags"
        count={rows.length}
        startsOpen={startsOpen}
        actions={<Button onClick={() => setIsEditing(true)}>Manage tags</Button>}
      >
        <Table
          variant="embedded"
          items={rows}
          trackBy="key"
          ariaLabels={{ tableLabel: 'Tags' }}
          columnDefinitions={[
            { id: 'key', header: 'Key', cell: ({ key }) => key, isRowHeader: true },
            { id: 'value', header: 'Value', cell: ({ value }) => value || EMPTY_VALUE },
          ]}
          empty={
            <EmptyState
              title="No tags"
              description={`No tags associated with this ${resourceType}.`}
            />
          }
        />
      </CollapsibleSection>
      {isEditing && (
        <ManageTagsModal
          arn={arn}
          resourceType={resourceType}
          tags={tags}
          onDismiss={() => setIsEditing(false)}
        />
      )}
    </>
  );
}
