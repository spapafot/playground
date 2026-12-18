import { DeleteResourceModal } from '../shared/DeleteResourceModal';
import {
  useDeleteFileSystem,
  useDeleteFileSystemAccessPoint,
  useDeleteMountTarget,
} from './file-systems-queries';

/** The console asks for this word, because IDs are too long to type. */
const CONFIRMATION_TEXT = 'confirm';

export function DeleteFileSystemModal({
  id,
  onDismiss,
  onDeleted,
}: {
  id: string;
  onDismiss: () => void;
  onDeleted?: () => void;
}) {
  const deleteFileSystem = useDeleteFileSystem();

  return (
    <DeleteResourceModal
      resourceType="file system"
      resourceName={CONFIRMATION_TEXT}
      successMessage={`Successfully deleted file system "${id}"`}
      mutation={deleteFileSystem}
      input={id}
      onDismiss={onDismiss}
      onDeleted={onDeleted}
    >
      This deletes the file system {id} with its access points and mount targets. The bucket and its
      objects stay as they are.
    </DeleteResourceModal>
  );
}

interface AttachmentModalProps {
  fileSystemId: string;
  /** The access point or the mount target to delete. */
  id: string;
  onDismiss: () => void;
  /** Extra work after a successful delete, such as leaving the deleted access point's page. */
  onDeleted?: () => void;
}

export function DeleteFileSystemAccessPointModal({
  fileSystemId,
  id,
  onDismiss,
  onDeleted,
}: AttachmentModalProps) {
  const deleteAccessPoint = useDeleteFileSystemAccessPoint(fileSystemId);

  return (
    <DeleteResourceModal
      resourceType="access point"
      resourceName={CONFIRMATION_TEXT}
      successMessage={`Successfully deleted access point "${id}"`}
      mutation={deleteAccessPoint}
      input={id}
      onDismiss={onDismiss}
      onDeleted={onDeleted}
    >
      Clients can no longer mount the file system through the access point {id}.
    </DeleteResourceModal>
  );
}

export function DeleteMountTargetModal({ fileSystemId, id, onDismiss }: AttachmentModalProps) {
  const deleteMountTarget = useDeleteMountTarget(fileSystemId);

  return (
    <DeleteResourceModal
      resourceType="mount target"
      resourceName={CONFIRMATION_TEXT}
      successMessage={`Successfully deleted mount target "${id}"`}
      mutation={deleteMountTarget}
      input={id}
      onDismiss={onDismiss}
    >
      Clients can no longer reach the file system through the mount target {id}.
    </DeleteResourceModal>
  );
}
