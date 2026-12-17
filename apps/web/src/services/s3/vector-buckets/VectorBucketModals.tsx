import { DeleteResourceModal } from '../shared/DeleteResourceModal';
import {
  useDeleteVector,
  useDeleteVectorBucket,
  useDeleteVectorIndex,
} from './vector-buckets-queries';
import type { VectorIndexId } from './vector-buckets-types';

interface DeleteModalProps {
  onDismiss: () => void;
  onDeleted?: () => void;
}

export function DeleteVectorBucketModal({
  name,
  onDismiss,
  onDeleted,
}: DeleteModalProps & { name: string }) {
  const deleteBucket = useDeleteVectorBucket();

  return (
    <DeleteResourceModal
      resourceType="vector bucket"
      resourceName={name}
      mutation={deleteBucket}
      input={name}
      onDismiss={onDismiss}
      onDeleted={onDeleted}
    >
      Delete every vector index of the vector bucket first. Deleting a vector bucket can&apos;t be
      undone.
    </DeleteResourceModal>
  );
}

export function DeleteVectorIndexModal({
  id,
  onDismiss,
  onDeleted,
}: DeleteModalProps & { id: VectorIndexId }) {
  const deleteIndex = useDeleteVectorIndex(id.bucketName);

  return (
    <DeleteResourceModal
      resourceType="vector index"
      resourceName={id.indexName}
      mutation={deleteIndex}
      input={id}
      onDismiss={onDismiss}
      onDeleted={onDeleted}
    >
      Deleting a vector index deletes all its vectors and can&apos;t be undone.
    </DeleteResourceModal>
  );
}

export function DeleteVectorModal({
  id,
  vectorKey,
  onDismiss,
}: DeleteModalProps & { id: VectorIndexId; vectorKey: string }) {
  const deleteVector = useDeleteVector(id);

  return (
    <DeleteResourceModal
      resourceType="vector"
      resourceName={vectorKey}
      mutation={deleteVector}
      input={vectorKey}
      onDismiss={onDismiss}
    >
      Deleting a vector can&apos;t be undone.
    </DeleteResourceModal>
  );
}
