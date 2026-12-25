import Button from '@cloudscape-design/components/button';
import ContentLayout from '@cloudscape-design/components/content-layout';
import Header from '@cloudscape-design/components/header';
import Modal from '@cloudscape-design/components/modal';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';
import { useParams } from 'react-router-dom';

import { freshData } from '../../../api/fresh-data';
import { dialogFailure } from '../../../components/dialog-failure';
import { FormModal } from '../../../components/FormModal';
import { LoadingState } from '../../../components/LoadingState';
import { ReservedTags } from '../../../components/ReservedTags';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { TagsEditor } from '../../../components/TagsEditor';
import { TagsTable } from '../../../components/TagsTable';
import { useNotifications } from '../../../shell/notifications';
import {
  editableTags,
  fromTagMap,
  toTagMap,
  validateTags,
  type TagDraft,
} from '../../../utils/tags';
import { changesSince } from '../changes-since';
import type { UserPoolDetail } from '../cognito-types';
import { PoolContent } from './PoolContent';
import { usePoolTags, useSetPoolTags } from './pools-queries';

interface PoolTagsModalProps {
  pool: UserPoolDetail;
  onDismiss: () => void;
}

interface PoolTagsFormProps extends PoolTagsModalProps {
  openedTags: Record<string, string>;
}

function PoolTagsForm({ pool, openedTags, onDismiss }: PoolTagsFormProps) {
  const { notify } = useNotifications();
  const setPoolTags = useSetPoolTags();
  // The pool is read again meanwhile, and a tag added elsewhere is not one to remove
  const [loadedTags] = useState(openedTags);
  const [tags, setTags] = useState<TagDraft[]>(() => fromTagMap(editableTags(openedTags)));
  // Errors stay hidden until the first save, then follow every edit
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const keyErrors = hasSubmitted ? validateTags(tags) : [];

  function save(): void {
    setHasSubmitted(true);
    if (validateTags(tags).some((message) => message !== null)) return;
    const editedTags = toTagMap(tags);
    if (!changesSince({ tags: editableTags(loadedTags) }, { tags: editedTags })) {
      onDismiss();
      return;
    }
    setPoolTags.mutate(
      { poolId: pool.id, value: { tags: editedTags, loaded: loadedTags } },
      {
        onSuccess: () => {
          notify({
            type: 'success',
            content: `Tags for user pool ${pool.name} updated successfully.`,
          });
          onDismiss();
        },
      },
    );
  }

  return (
    <FormModal
      size="large"
      header="Manage tags"
      saving={setPoolTags.isPending}
      error={dialogFailure(setPoolTags.error, 'Failed to update tags')}
      onSave={save}
      onDismiss={onDismiss}
    >
      <SpaceBetween size="l">
        <ReservedTags tags={loadedTags} />
        <TagsEditor tags={tags} keyErrors={keyErrors} onChange={setTags} />
      </SpaceBetween>
    </FormModal>
  );
}

/** Built without a capture, from console conventions. Mount it only while it is open. */
function ManagePoolTagsModal({ pool, onDismiss }: PoolTagsModalProps) {
  const query = usePoolTags(pool.id);
  const tags = freshData(query);
  if (tags) return <PoolTagsForm pool={pool} openedTags={tags} onDismiss={onDismiss} />;
  return (
    <Modal visible header="Manage tags" closeAriaLabel="Close dialog" onDismiss={onDismiss}>
      {query.error ? (
        <ResourceErrorAlert
          error={query.error}
          resourceLabel="tags"
          onRetry={() => void query.refetch()}
        />
      ) : (
        <LoadingState text="Loading tags" />
      )}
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
      {isModalOpen && <ManagePoolTagsModal pool={pool} onDismiss={() => setIsModalOpen(false)} />}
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
