import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Modal from '@cloudscape-design/components/modal';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import { LoadingState } from '../../components/LoadingState';
import { ResourceErrorAlert } from '../../components/ResourceErrorAlert';
import { TagsEditor } from '../../components/TagsEditor';
import { TagsTable } from '../../components/TagsTable';
import { useNotifications, useReportError } from '../../shell/notifications';
import { fromTagMap, toTagMap, validateTags, type TagDraft } from '../../utils/tags';
import { useApiTags, useSetApiTags } from './apigateway-queries';
import type { TaggableApiKind } from './apigateway-types';

interface ApiTagsProps {
  kind: TaggableApiKind;
  apiId: string;
  /** For the success flash; the ID while the API loads. */
  apiName: string;
}

interface ManageApiTagsModalProps extends ApiTagsProps {
  tags: Record<string, string>;
  onDismiss: () => void;
}

/** Built without a capture, like the other Manage tags dialogs. Mount it only while open. */
function ManageApiTagsModal({
  kind,
  apiId,
  apiName,
  tags: currentTags,
  onDismiss,
}: ManageApiTagsModalProps) {
  const { notify } = useNotifications();
  const reportError = useReportError();
  const setTags = useSetApiTags(kind, apiId);
  const [tags, setTagDrafts] = useState<TagDraft[]>(() => fromTagMap(currentTags));
  // Errors stay hidden until the first save, then follow every edit
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const keyErrors = hasSubmitted ? validateTags(tags) : [];

  function save(): void {
    setHasSubmitted(true);
    if (validateTags(tags).some((message) => message !== null)) return;
    setTags.mutate(toTagMap(tags), {
      onSuccess: () => {
        notify({ type: 'success', content: `Successfully updated the tags of ${apiName}.` });
        onDismiss();
      },
      onError: (error) => reportError(error, 'Failed to update tags'),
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
      <TagsEditor tags={tags} keyErrors={keyErrors} onChange={setTagDrafts} />
    </Modal>
  );
}

/** The "Tags" container of an HTTP or REST API, built without a capture. */
export function ApiTags({ kind, apiId, apiName }: ApiTagsProps) {
  const { data: tags, error, isPending, refetch } = useApiTags(kind, apiId);
  const [isManaging, setIsManaging] = useState(false);

  if (error) {
    return <ResourceErrorAlert error={error} resourceLabel="tags" onRetry={() => void refetch()} />;
  }
  if (isPending) return <LoadingState text="Loading tags" />;

  return (
    <>
      <TagsTable
        tags={tags}
        emptyDescription="This API has no tags."
        actions={<Button onClick={() => setIsManaging(true)}>Manage tags</Button>}
      />
      {isManaging && (
        <ManageApiTagsModal
          kind={kind}
          apiId={apiId}
          apiName={apiName}
          tags={tags}
          onDismiss={() => setIsManaging(false)}
        />
      )}
    </>
  );
}
