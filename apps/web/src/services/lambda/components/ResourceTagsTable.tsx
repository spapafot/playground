import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Modal from '@cloudscape-design/components/modal';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';

import { request, type ApiError } from '../../../api/client';
import { TagsEditor } from '../../../components/TagsEditor';
import { TagsTable } from '../../../components/TagsTable';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { fromTagMap, toTagMap } from '../../../utils/tags';
import { validateLambdaTags } from '../lambda-tags';
import { lambdaQueryKeys } from '../lambda-queries';
import { QueryState } from './QueryState';

type TagMap = Record<string, string>;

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
  const reportError = useReportError();
  const [drafts, setDrafts] = useState(() => fromTagMap(tags));
  const [isSubmitted, setIsSubmitted] = useState(false);
  const keyErrors = validateLambdaTags(drafts);
  const setTags = useMutation<void, ApiError, TagMap>({
    mutationFn: (newTags) =>
      request<void>(tagsPath(resourceArn), { method: 'PUT', body: { tags: newTags } }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: tagsKey(resourceArn) }),
  });

  function save(): void {
    setIsSubmitted(true);
    if (keyErrors.some(Boolean)) return;
    setTags.mutate(toTagMap(drafts), {
      onSuccess: () => {
        notify({ type: 'success', content: 'Successfully updated the tags.' });
        onDismiss();
      },
      onError: (error) => reportError(error, 'Failed to update the tags'),
    });
  }

  return (
    <Modal
      visible
      size="large"
      header="Manage tags"
      closeAriaLabel="Close dialog"
      onDismiss={onDismiss}
      footer={
        <Box float="right">
          <SpaceBetween direction="horizontal" size="xs">
            <Button variant="link" onClick={onDismiss}>
              Cancel
            </Button>
            <Button variant="primary" loading={setTags.isPending} onClick={save}>
              Save
            </Button>
          </SpaceBetween>
        </Box>
      }
    >
      <TagsEditor
        tags={drafts}
        keyErrors={isSubmitted ? keyErrors : undefined}
        onChange={setDrafts}
      />
    </Modal>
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
