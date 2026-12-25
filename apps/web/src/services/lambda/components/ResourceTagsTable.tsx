import Button from '@cloudscape-design/components/button';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';

import { request, type ApiError } from '../../../api/client';
import { dialogFailure } from '../../../components/dialog-failure';
import { FormModal } from '../../../components/FormModal';
import { ReservedTags } from '../../../components/ReservedTags';
import { TagsEditor } from '../../../components/TagsEditor';
import { TagsTable } from '../../../components/TagsTable';
import { useNotifications } from '../../../shell/notifications';
import { changedFields } from '../../../utils/changed-fields';
import { editableTags, fromTagMap, toTagMap, validateTags } from '../../../utils/tags';
import { lambdaQueryKeys } from '../lambda-queries';
import type { SaveTagsInput, TagMap } from '../settings/function-tags-api';
import { QueryState } from './QueryState';

const tagsPath = (arn: string) => `/lambda/resource-tags/${encodeURIComponent(arn)}`;
const tagsKey = (arn: string) => [...lambdaQueryKeys.all, 'resource-tags', arn] as const;

interface ManageTagsModalProps {
  resourceArn: string;
  tags: TagMap;
  onDismiss: () => void;
}

function ManageTagsModal({ resourceArn, tags, onDismiss }: ManageTagsModalProps) {
  const queryClient = useQueryClient();
  const { notify } = useNotifications();
  const [allTags] = useState(tags);
  const loaded = editableTags(allTags);
  const [drafts, setDrafts] = useState(() => fromTagMap(loaded));
  const [isSubmitted, setIsSubmitted] = useState(false);
  const keyErrors = validateTags(drafts);
  const setTags = useMutation<void, ApiError, SaveTagsInput>({
    mutationFn: (input) => request<void>(tagsPath(resourceArn), { method: 'PUT', body: input }),
    // Also after a failure, which may have saved a part
    onSettled: () => queryClient.invalidateQueries({ queryKey: tagsKey(resourceArn) }),
  });

  function save(): void {
    setIsSubmitted(true);
    if (keyErrors.some(Boolean)) return;
    const changes = changedFields({ tags: loaded }, { tags: toTagMap(drafts) });
    if (!changes.tags) {
      onDismiss();
      return;
    }
    const input = { tags: changes.tags, loaded };
    setTags.mutate(input, {
      onSuccess: () => {
        notify({ type: 'success', content: 'Successfully updated the tags.' });
        onDismiss();
      },
    });
  }

  return (
    <FormModal
      size="large"
      header="Manage tags"
      saveLabel="Save"
      saving={setTags.isPending}
      error={dialogFailure(setTags.error, 'Failed to update the tags')}
      onSave={save}
      onDismiss={onDismiss}
    >
      <SpaceBetween size="l">
        <ReservedTags tags={allTags} />
        <TagsEditor
          tags={drafts}
          keyErrors={isSubmitted ? keyErrors : undefined}
          onChange={setDrafts}
        />
      </SpaceBetween>
    </FormModal>
  );
}

/** The tags of a Lambda resource that is named by its ARN, such as an event source mapping. */
export function ResourceTagsTable({ resourceArn }: { resourceArn: string }) {
  const [isManaging, setIsManaging] = useState(false);
  const query = useQuery<TagMap, ApiError>({
    queryKey: tagsKey(resourceArn),
    queryFn: async () => (await request<{ tags: TagMap }>(tagsPath(resourceArn))).tags,
  });
  return (
    <QueryState query={query} resourceLabel="tags">
      {(tags) => (
        <>
          <TagsTable
            tags={tags}
            emptyDescription="There are no tags associated with this resource."
            actions={<Button onClick={() => setIsManaging(true)}>Manage tags</Button>}
          />
          {isManaging && (
            <ManageTagsModal
              resourceArn={resourceArn}
              tags={tags}
              onDismiss={() => setIsManaging(false)}
            />
          )}
        </>
      )}
    </QueryState>
  );
}
