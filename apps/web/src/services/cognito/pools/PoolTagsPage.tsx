import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import ContentLayout from '@cloudscape-design/components/content-layout';
import Header from '@cloudscape-design/components/header';
import Modal from '@cloudscape-design/components/modal';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';
import { useParams } from 'react-router-dom';

import { LoadingState } from '../../../components/LoadingState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { TagsEditor } from '../../../components/TagsEditor';
import { TagsTable } from '../../../components/TagsTable';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { fromTagMap, toTagMap, validateTags, type TagDraft } from '../../../utils/tags';
import type { UserPoolDetail } from '../cognito-types';
import { PoolContent } from './PoolContent';
import { usePoolTags, useSetPoolTags } from './pools-queries';

interface ManagePoolTagsModalProps {
  pool: UserPoolDetail;
  tags: Record<string, string>;
  onDismiss: () => void;
}

/** Built without a capture, from console conventions. Mount it only while it is open. */
function ManagePoolTagsModal({ pool, tags: currentTags, onDismiss }: ManagePoolTagsModalProps) {
  const { notify } = useNotifications();
  const reportError = useReportError();
  const setPoolTags = useSetPoolTags();
  const [tags, setTags] = useState<TagDraft[]>(() => fromTagMap(currentTags));
  // Errors stay hidden until the first save, then follow every edit
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const keyErrors = hasSubmitted ? validateTags(tags) : [];

  function save(): void {
    setHasSubmitted(true);
    if (validateTags(tags).some((message) => message !== null)) return;
    setPoolTags.mutate(
      { poolId: pool.id, value: toTagMap(tags) },
      {
        onSuccess: () => {
          notify({
            type: 'success',
            content: `Tags for user pool ${pool.name} updated successfully.`,
          });
          onDismiss();
        },
        onError: (error) => reportError(error, 'Failed to update tags'),
      },
    );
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
            <Button variant="primary" loading={setPoolTags.isPending} onClick={save}>
              Save changes
            </Button>
          </SpaceBetween>
        </Box>
      }
    >
      <TagsEditor tags={tags} keyErrors={keyErrors} onChange={setTags} />
    </Modal>
  );
}

function PoolTags({ pool }: { pool: UserPoolDetail }) {
  const { data: tags, error, refetch } = usePoolTags(pool.id);
  const [isModalOpen, setIsModalOpen] = useState(false);

  if (error) {
    return <ResourceErrorAlert error={error} resourceLabel="tags" onRetry={() => void refetch()} />;
  }
  if (!tags) return <LoadingState text="Loading tags" />;
  return (
    <>
      <TagsTable
        tags={tags}
        emptyDescription="This user pool does not have any tags."
        actions={<Button onClick={() => setIsModalOpen(true)}>Manage tags</Button>}
      />
      {isModalOpen && (
        <ManagePoolTagsModal pool={pool} tags={tags} onDismiss={() => setIsModalOpen(false)} />
      )}
    </>
  );
}

export function PoolTagsPage() {
  const { poolId = '' } = useParams();
  return (
    <ContentLayout header={<Header variant="h1">Tags</Header>}>
      <PoolContent poolId={poolId}>{(pool) => <PoolTags pool={pool} />}</PoolContent>
    </ContentLayout>
  );
}
