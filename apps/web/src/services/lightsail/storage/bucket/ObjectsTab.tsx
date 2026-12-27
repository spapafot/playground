import Alert from '@cloudscape-design/components/alert';
import Box from '@cloudscape-design/components/box';
import BreadcrumbGroup from '@cloudscape-design/components/breadcrumb-group';
import Button from '@cloudscape-design/components/button';
import FileUpload from '@cloudscape-design/components/file-upload';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import Link from '@cloudscape-design/components/link';
import Modal from '@cloudscape-design/components/modal';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table from '@cloudscape-design/components/table';
import { useState } from 'react';

import { DoubleClickGuard } from '../../../../components/DoubleClickGuard';
import { EmptyState } from '../../../../components/EmptyState';
import { ResourceErrorAlert } from '../../../../components/ResourceErrorAlert';
import { formatDateTime } from '../../../../utils/format';
import { useNotifications, useReportError } from '../../../../shell/notifications';
import { EMPTY_VALUE } from '../../../../config';
import { objectDownloadUrl } from '../storage-api';
import { formatBytes, splitPrefix } from '../storage-format';
import {
  useBucketObjects,
  useCreateFolder,
  useDeleteObjects,
  useUploadObjects,
} from '../storage-queries';

const MAX_FOLDER_NAME_LENGTH = 1024;

interface ObjectRow {
  /** The object's key, or the folder's prefix. */
  id: string;
  name: string;
  isFolder: boolean;
  size: number | null;
  lastModified: string | null;
}

function folderNameError(name: string): string | null {
  const trimmed = name.trim();
  if (!trimmed) return 'Enter a folder name.';
  if (trimmed.includes('/')) return 'A folder name cannot contain "/".';
  if (trimmed.length > MAX_FOLDER_NAME_LENGTH) return 'Use at most 1,024 characters.';
  return null;
}

function plural(count: number, noun: string): string {
  return `${count} ${noun}${count === 1 ? '' : 's'}`;
}

interface UploadModalProps {
  bucketName: string;
  prefix: string;
  onDismiss: () => void;
}

/** "Upload files" (built without a capture): the files go into the folder being browsed. */
function UploadModal({ bucketName, prefix, onDismiss }: UploadModalProps) {
  const [files, setFiles] = useState<File[]>([]);
  const upload = useUploadObjects(bucketName);
  const { notify } = useNotifications();
  const reportError = useReportError();

  function confirm(): void {
    upload.mutate(
      { prefix, files },
      {
        onSuccess: (count) => {
          notify({
            type: 'success',
            content: `Uploaded ${plural(count, 'file')} to ${bucketName}.`,
          });
          onDismiss();
        },
        onError: (error) => reportError(error, `Failed to upload to ${bucketName}`),
      },
    );
  }

  return (
    <Modal
      visible
      header="Upload files"
      onDismiss={onDismiss}
      footer={
        <Box float="right">
          <SpaceBetween direction="horizontal" size="xs">
            <Button variant="link" onClick={onDismiss}>
              Cancel
            </Button>
            <DoubleClickGuard>
              <Button
                variant="primary"
                disabled={files.length === 0}
                loading={upload.isPending}
                onClick={confirm}
              >
                Upload
              </Button>
            </DoubleClickGuard>
          </SpaceBetween>
        </Box>
      }
    >
      <FormField
        label="Files"
        description={`The files are stored in ${prefix ? `the folder ${prefix}` : 'the bucket root'}. A file with the name of an existing object replaces it.`}
      >
        <FileUpload
          multiple
          value={files}
          onChange={({ detail }) => setFiles(detail.value)}
          showFileSize
          showFileLastModified
          i18nStrings={{
            uploadButtonText: (multiple) => (multiple ? 'Choose files' : 'Choose file'),
            dropzoneText: (multiple) => (multiple ? 'Drop files to upload' : 'Drop file to upload'),
            removeFileAriaLabel: (index) => `Remove file ${index + 1}`,
            limitShowFewer: 'Show fewer files',
            limitShowMore: 'Show more files',
            errorIconAriaLabel: 'Error',
            warningIconAriaLabel: 'Warning',
          }}
        />
      </FormField>
    </Modal>
  );
}

interface CreateFolderModalProps {
  bucketName: string;
  prefix: string;
  onDismiss: () => void;
}

function CreateFolderModal({ bucketName, prefix, onDismiss }: CreateFolderModalProps) {
  const [folderName, setFolderName] = useState('');
  const [isSubmitted, setSubmitted] = useState(false);
  const createFolder = useCreateFolder(bucketName);
  const { notify } = useNotifications();
  const reportError = useReportError();
  const error = folderNameError(folderName);

  function confirm(): void {
    setSubmitted(true);
    if (error) return;
    const name = folderName.trim();
    createFolder.mutate(
      { prefix, folderName: name },
      {
        onSuccess: () => {
          notify({ type: 'success', content: `Created the folder ${prefix}${name}/.` });
          onDismiss();
        },
        onError: (failure) => reportError(failure, `Failed to create the folder ${name}`),
      },
    );
  }

  return (
    <Modal
      visible
      header="Create folder"
      onDismiss={onDismiss}
      footer={
        <Box float="right">
          <SpaceBetween direction="horizontal" size="xs">
            <Button variant="link" onClick={onDismiss}>
              Cancel
            </Button>
            <DoubleClickGuard>
              <Button variant="primary" loading={createFolder.isPending} onClick={confirm}>
                Create folder
              </Button>
            </DoubleClickGuard>
          </SpaceBetween>
        </Box>
      }
    >
      <FormField
        label="Folder name"
        description={`The folder is created in ${prefix || 'the bucket root'}.`}
        errorText={isSubmitted ? error : null}
      >
        <Input value={folderName} onChange={({ detail }) => setFolderName(detail.value)} />
      </FormField>
    </Modal>
  );
}

interface DeleteObjectsModalProps {
  bucketName: string;
  rows: readonly ObjectRow[];
  onDismiss: () => void;
  onDeleted: () => void;
}

function DeleteObjectsModal({ bucketName, rows, onDismiss, onDeleted }: DeleteObjectsModalProps) {
  const deleteObjects = useDeleteObjects(bucketName);
  const { notify } = useNotifications();
  const reportError = useReportError();
  const hasFolders = rows.some((row) => row.isFolder);

  function confirm(): void {
    deleteObjects.mutate(
      {
        keys: rows.filter((row) => !row.isFolder).map((row) => row.id),
        prefixes: rows.filter((row) => row.isFolder).map((row) => row.id),
      },
      {
        onSuccess: (deletedCount) => {
          notify({
            type: 'success',
            content: `Deleted ${plural(deletedCount, 'object')} from ${bucketName}.`,
          });
          onDeleted();
        },
        onError: (error) => reportError(error, `Failed to delete objects from ${bucketName}`),
      },
    );
  }

  return (
    <Modal
      visible
      header={`Delete ${plural(rows.length, 'item')}?`}
      onDismiss={onDismiss}
      footer={
        <Box float="right">
          <SpaceBetween direction="horizontal" size="xs">
            <Button variant="link" onClick={onDismiss}>
              Cancel
            </Button>
            <DoubleClickGuard>
              <Button variant="primary" loading={deleteObjects.isPending} onClick={confirm}>
                Delete
              </Button>
            </DoubleClickGuard>
          </SpaceBetween>
        </Box>
      }
    >
      <SpaceBetween size="s">
        <Box variant="p">
          {hasFolders
            ? 'Deleting a folder deletes every object in it. This cannot be undone.'
            : 'Deleting objects cannot be undone.'}
        </Box>
        <ul>
          {rows.map((row) => (
            <li key={row.id}>{row.id}</li>
          ))}
        </ul>
      </SpaceBetween>
    </Modal>
  );
}

type OpenModal = 'upload' | 'folder' | null;

/**
 * Objects (built without a capture): the bucket's folders and objects one folder at a time,
 * read through the emulator's S3 API, with Upload, Create folder, Download and Delete.
 */
export function ObjectsTab({ bucketName }: { bucketName: string }) {
  const [prefix, setPrefix] = useState('');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [openModal, setOpenModal] = useState<OpenModal>(null);
  // Kept apart from the selection, which the refreshed list drops before the dialog reports success
  const [deletingRows, setDeletingRows] = useState<readonly ObjectRow[]>([]);
  const listing = useBucketObjects(bucketName, prefix);

  const rows: ObjectRow[] = [
    ...(listing.data?.folders ?? []).map((folder) => ({
      id: folder.prefix,
      name: `${folder.name}/`,
      isFolder: true,
      size: null,
      lastModified: null,
    })),
    ...(listing.data?.objects ?? []).map((object) => ({
      id: object.key,
      name: object.name,
      isFolder: false,
      size: object.size,
      lastModified: object.lastModified,
    })),
  ];
  const selected = rows.filter((row) => selectedIds.includes(row.id));
  const singleObject = selected.length === 1 && !selected[0]?.isFolder ? selected[0] : undefined;

  function openFolder(folderPrefix: string): void {
    setPrefix(folderPrefix);
    setSelectedIds([]);
  }

  const crumbs = [
    { text: bucketName, href: '' },
    ...splitPrefix(prefix).map((crumb) => ({ text: crumb.name, href: crumb.prefix })),
  ];

  return (
    <SpaceBetween size="m">
      {listing.data?.isTruncated && (
        <Alert type="info">
          This folder holds more entries than one listing reads, so only the first 10,000 are shown.
        </Alert>
      )}
      <Table<ObjectRow>
        items={rows}
        loading={listing.isPending}
        loadingText="Loading objects"
        trackBy="id"
        selectionType="multi"
        selectedItems={selected}
        onSelectionChange={({ detail }) =>
          setSelectedIds(detail.selectedItems.map((row) => row.id))
        }
        ariaLabels={{
          selectionGroupLabel: 'Object selection',
          allItemsSelectionLabel: () => 'Select all objects',
          itemSelectionLabel: (_selection, row) => `Select ${row.name}`,
          tableLabel: 'Objects',
        }}
        header={
          <SpaceBetween size="xs">
            <Header
              variant="h2"
              counter={listing.data ? `(${rows.length})` : undefined}
              description="Objects are stored in the emulator's S3 store under the bucket's name."
              actions={
                <SpaceBetween direction="horizontal" size="xs">
                  <Button
                    iconName="refresh"
                    ariaLabel="Refresh objects"
                    loading={listing.isFetching && !listing.isPending}
                    onClick={() => void listing.refetch()}
                  />
                  <Button
                    disabled={selected.length === 0}
                    onClick={() => setDeletingRows(selected)}
                  >
                    Delete
                  </Button>
                  <Button
                    disabled={!singleObject}
                    href={singleObject ? objectDownloadUrl(bucketName, singleObject.id) : undefined}
                    download={singleObject?.name ?? true}
                  >
                    Download
                  </Button>
                  <Button onClick={() => setOpenModal('folder')}>Create folder</Button>
                  <Button variant="primary" onClick={() => setOpenModal('upload')}>
                    Upload
                  </Button>
                </SpaceBetween>
              }
            >
              Objects
            </Header>
            <BreadcrumbGroup
              ariaLabel="Folder path"
              items={crumbs}
              onFollow={(event) => {
                event.preventDefault();
                openFolder(event.detail.href);
              }}
            />
          </SpaceBetween>
        }
        columnDefinitions={[
          {
            id: 'name',
            header: 'Name',
            isRowHeader: true,
            cell: (row) =>
              row.isFolder ? <Link onFollow={() => openFolder(row.id)}>{row.name}</Link> : row.name,
          },
          { id: 'type', header: 'Type', cell: (row) => (row.isFolder ? 'Folder' : 'Object') },
          {
            id: 'size',
            header: 'Size',
            cell: (row) => (row.size === null ? EMPTY_VALUE : formatBytes(row.size)),
          },
          {
            id: 'lastModified',
            header: 'Last modified',
            cell: (row) => formatDateTime(row.lastModified),
          },
        ]}
        empty={
          listing.error ? (
            <ResourceErrorAlert
              error={listing.error}
              resourceLabel="objects"
              onRetry={() => void listing.refetch()}
            />
          ) : (
            <EmptyState
              title="No objects"
              description={
                prefix ? 'This folder is empty.' : 'Upload files to store them in this bucket.'
              }
              action={<Button onClick={() => setOpenModal('upload')}>Upload</Button>}
            />
          )
        }
      />
      {openModal === 'upload' && (
        <UploadModal bucketName={bucketName} prefix={prefix} onDismiss={() => setOpenModal(null)} />
      )}
      {openModal === 'folder' && (
        <CreateFolderModal
          bucketName={bucketName}
          prefix={prefix}
          onDismiss={() => setOpenModal(null)}
        />
      )}
      {deletingRows.length > 0 && (
        <DeleteObjectsModal
          bucketName={bucketName}
          rows={deletingRows}
          onDismiss={() => setDeletingRows([])}
          onDeleted={() => {
            setSelectedIds([]);
            setDeletingRows([]);
          }}
        />
      )}
    </SpaceBetween>
  );
}
