import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import Link from '@cloudscape-design/components/link';
import Modal from '@cloudscape-design/components/modal';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Textarea from '@cloudscape-design/components/textarea';
import { useState } from 'react';

import { saveFailure } from '../../../api/use-loaded-state';
import { FormModal } from '../../../components/FormModal';
import { JsonBlock } from '../../../components/JsonBlock';
import { LoadingState } from '../../../components/LoadingState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { useNotifications } from '../../../shell/notifications';
import { S3ResourceTable } from '../shared/S3ResourceTable';
import { usePutVector, useVector, useVectors } from './vector-buckets-queries';
import type { VectorIndexDetail, VectorIndexId } from './vector-buckets-types';
import { DeleteVectorModal } from './VectorBucketModals';
import { formatMetadata, parseJsonObject, parseVector } from './vector-text';

const DATA_ROWS = 4;
const JSON_INDENT = 2;

type OpenModal = { kind: 'put' } | { kind: 'view' | 'delete'; vectorKey: string } | null;

function PutVectorModal({
  id,
  dimension,
  onDismiss,
}: {
  id: VectorIndexId;
  dimension: number | null;
  onDismiss: () => void;
}) {
  const { notify } = useNotifications();
  const putVector = usePutVector(id);
  const [vectorKey, setVectorKey] = useState('');
  const [dataText, setDataText] = useState('');
  const [metadataText, setMetadataText] = useState('');
  const [isSubmitted, setIsSubmitted] = useState(false);
  const keyError = vectorKey.trim() ? undefined : 'Enter a key.';
  const data = parseVector(dataText, dimension);
  const metadata = parseJsonObject(metadataText);

  function submit(): void {
    setIsSubmitted(true);
    if (keyError || !data.value || metadata.value === undefined) return;
    putVector.mutate(
      {
        key: vectorKey,
        data: data.value,
        ...(metadata.value ? { metadata: metadata.value } : {}),
      },
      {
        onSuccess: () => {
          notify({ type: 'success', content: `Successfully put vector "${vectorKey}"` });
          onDismiss();
        },
      },
    );
  }

  return (
    <FormModal
      size="large"
      header="Put vector"
      saveLabel="Put vector"
      error={saveFailure(putVector.error, 'Failed to put vector')}
      saving={putVector.isPending}
      onSave={submit}
      onDismiss={onDismiss}
    >
      <SpaceBetween size="l">
        <FormField
          label="Key"
          description="A vector with the same key is replaced."
          errorText={isSubmitted ? keyError : undefined}
        >
          <Input value={vectorKey} onChange={({ detail }) => setVectorKey(detail.value)} />
        </FormField>
        <FormField
          label="Vector data"
          description={`${dimension ?? 'The'} numbers, separated by commas.`}
          errorText={isSubmitted ? data.error : undefined}
        >
          <Textarea
            rows={DATA_ROWS}
            value={dataText}
            placeholder="[0.1, 0.2, 0.3]"
            onChange={({ detail }) => setDataText(detail.value)}
          />
        </FormField>
        <FormField
          label={
            <>
              Metadata - <i>optional</i>
            </>
          }
          description="A JSON object. Queries can filter by its keys."
          errorText={isSubmitted ? metadata.error : undefined}
        >
          <Textarea
            rows={DATA_ROWS}
            value={metadataText}
            placeholder='{"genre": "drama"}'
            onChange={({ detail }) => setMetadataText(detail.value)}
          />
        </FormField>
      </SpaceBetween>
    </FormModal>
  );
}

function ViewVectorModal({
  id,
  vectorKey,
  onDismiss,
}: {
  id: VectorIndexId;
  vectorKey: string;
  onDismiss: () => void;
}) {
  const { data: vector, error, refetch } = useVector(id, vectorKey);

  return (
    <Modal
      visible
      size="large"
      header={vectorKey}
      closeAriaLabel="Close dialog"
      onDismiss={onDismiss}
      footer={
        <Box float="right">
          <Button variant="primary" onClick={onDismiss}>
            Close
          </Button>
        </Box>
      }
    >
      {error && (
        <ResourceErrorAlert
          error={error}
          resourceLabel="the vector"
          onRetry={() => void refetch()}
        />
      )}
      {!error && !vector && <LoadingState text="Loading vector" />}
      {vector && (
        <SpaceBetween size="l">
          <FormField label={`Vector data (${vector.data.length})`} stretch>
            <JsonBlock label="Vector data" text={JSON.stringify(vector.data)} showCopyButton />
          </FormField>
          <FormField label="Metadata" stretch>
            <JsonBlock
              label="Metadata"
              text={JSON.stringify(vector.metadata ?? {}, null, JSON_INDENT)}
              showCopyButton
            />
          </FormField>
        </SpaceBetween>
      )}
    </Modal>
  );
}

export function VectorsTab({ index, id }: { index: VectorIndexDetail; id: VectorIndexId }) {
  const query = useVectors(id);
  const [openModal, setOpenModal] = useState<OpenModal>(null);
  const openPut = () => setOpenModal({ kind: 'put' });

  return (
    <>
      <S3ResourceTable
        title="Vectors"
        resourceLabel="vectors"
        description="The filter searches the vectors loaded so far."
        query={query}
        itemKey={(vector) => vector.key}
        searchText={(vector) => `${vector.key} ${formatMetadata(vector.metadata)}`}
        filterPlaceholder="Find vectors by key or metadata"
        hasMoreItems={query.hasNextPage}
        emptyDescription="This vector index doesn't have any vectors."
        emptyAction={<Button onClick={openPut}>Put vector</Button>}
        renderActions={(selected) => (
          <SpaceBetween direction="horizontal" size="xs">
            {query.hasNextPage && (
              <Button loading={query.isFetchingNextPage} onClick={() => void query.fetchNextPage()}>
                Load more
              </Button>
            )}
            <Button
              disabled={!selected}
              onClick={() => selected && setOpenModal({ kind: 'delete', vectorKey: selected.key })}
            >
              Delete
            </Button>
            <Button variant="primary" onClick={openPut}>
              Put vector
            </Button>
          </SpaceBetween>
        )}
        columnDefinitions={[
          {
            id: 'key',
            header: 'Key',
            cell: ({ key }) => (
              <Link
                variant="primary"
                onFollow={() => setOpenModal({ kind: 'view', vectorKey: key })}
              >
                {key}
              </Link>
            ),
            sortingField: 'key',
            isRowHeader: true,
          },
          {
            id: 'metadata',
            header: 'Metadata',
            cell: ({ metadata }) => formatMetadata(metadata),
          },
        ]}
      />
      {openModal?.kind === 'put' && (
        <PutVectorModal id={id} dimension={index.dimension} onDismiss={() => setOpenModal(null)} />
      )}
      {openModal?.kind === 'view' && (
        <ViewVectorModal
          id={id}
          vectorKey={openModal.vectorKey}
          onDismiss={() => setOpenModal(null)}
        />
      )}
      {openModal?.kind === 'delete' && (
        <DeleteVectorModal
          id={id}
          vectorKey={openModal.vectorKey}
          onDismiss={() => setOpenModal(null)}
        />
      )}
    </>
  );
}
