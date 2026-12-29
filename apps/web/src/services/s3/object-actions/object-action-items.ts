import type { ButtonDropdownProps } from '@cloudscape-design/components/button-dropdown';

import { supportsObjectAction } from '../directory-buckets/directory-bucket-objects';
import { buildDownloadUrl } from '../s3-api';
import { formatStorageClass, toObjectRef } from '../s3-format';
import type { ObjectActionId } from '../s3-paths';
import type { ObjectRow } from '../s3-types';
import { ACLS_DISABLED_REASON } from '../permissions/object-ownership';
import { isArchived } from '../storage-class/storage-classes';

export const COPY_URI_ID = 'copy-s3-uri';
export const COPY_URL_ID = 'copy-url';
export const DOWNLOAD_ID = 'download';
export const OPEN_ID = 'open';
export const PRESIGN_ID = 'presign';
export const RENAME_ID = 'rename';

const CURRENT_VERSIONS_ONLY = 'This action is available only for current objects, not versions.';

/**
 * Why Download and Open are off for a row: S3 refuses to read an archived object until a restore
 * makes a temporary copy of it.
 */
export function unreadableObjectReason(row: ObjectRow | undefined): string | undefined {
  if (row?.kind !== 'file' || !isArchived(row.storageClass)) return undefined;
  if (row.restore) {
    return row.restore.isOngoing
      ? 'The object is being restored. You can download and open it when the restore is done.'
      : undefined;
  }
  return (
    `Objects in the ${formatStorageClass(row.storageClass)} storage class can't be downloaded ` +
    'or opened until you restore them. Use "Initiate restore" first.'
  );
}

function isRestorable(row: ObjectRow): boolean {
  return row.kind === 'folder' || isArchived(row.storageClass);
}

/** Leaves out the entries, also inside groups, that the bucket can't carry out. */
function keepSupported(
  bucketName: string,
  items: ButtonDropdownProps.Items,
): ButtonDropdownProps.Items {
  return items.flatMap((item): ButtonDropdownProps.ItemOrGroup[] => {
    if ('items' in item) return [{ ...item, items: keepSupported(bucketName, item.items) }];
    return supportsObjectAction(bucketName, item.id) ? [item] : [];
  });
}

interface BucketState {
  /** Object Ownership "Bucket owner enforced" turns ACLs off, so no ACL can make objects public. */
  areAclsDisabled: boolean;
}

/**
 * Each entry of the "Actions" menu, off when the selection doesn't fit the action and left out
 * when the bucket can't carry it out.
 */
export function buildObjectActionItems(
  bucketName: string,
  rows: readonly ObjectRow[],
  { areAclsDisabled }: BucketState = { areAclsDisabled: false },
): ButtonDropdownProps.Items {
  const [firstRow] = rows;
  const singleRow = rows.length === 1 ? firstRow : undefined;
  const singleFile =
    singleRow?.kind === 'file' && !singleRow.version?.isDeleteMarker ? singleRow : undefined;
  const unreadableReason = unreadableObjectReason(singleFile);
  const readableFile = unreadableReason ? undefined : singleFile;
  const hasSelection = rows.length > 0;
  const hasVersions = rows.some((row) => row.kind === 'file' && row.version);
  const hasDeleteMarkers = rows.some((row) => row.kind === 'file' && row.version?.isDeleteMarker);
  const hasContent = hasSelection && !hasDeleteMarkers;
  const link = (disposition: 'attachment' | 'inline') =>
    readableFile && buildDownloadUrl(bucketName, toObjectRef(readableFile), disposition);

  const action = (id: ObjectActionId, text: string, isEnabled: boolean) => ({
    id,
    text,
    disabled: !isEnabled,
  });
  const editAction = (id: ObjectActionId | typeof RENAME_ID, text: string, isEnabled = true) => ({
    id,
    text,
    disabled: !hasSelection || hasVersions || !isEnabled,
    disabledReason: hasVersions ? CURRENT_VERSIONS_ONLY : undefined,
  });

  return keepSupported(bucketName, [
    { id: COPY_URI_ID, text: 'Copy S3 URI', disabled: !singleRow },
    { id: COPY_URL_ID, text: 'Copy URL', disabled: !singleRow },
    {
      id: DOWNLOAD_ID,
      text: 'Download',
      disabled: !readableFile,
      disabledReason: unreadableReason,
      href: link('attachment'),
      download: true,
    },
    {
      id: OPEN_ID,
      text: 'Open',
      disabled: !readableFile,
      disabledReason: unreadableReason,
      href: link('inline'),
      external: true,
      externalIconAriaLabel: '(opens in a new tab)',
    },
    action('delete', 'Delete', hasSelection),
    { id: PRESIGN_ID, text: 'Share with a presigned URL', disabled: !singleFile },
    action('size', 'Calculate total size', hasContent),
    action('copy', 'Copy', hasContent),
    editAction('move', 'Move'),
    action('restore', 'Initiate restore', hasContent && rows.every(isRestorable)),
    {
      text: 'Edit actions',
      items: [
        editAction(RENAME_ID, 'Rename object', singleFile !== undefined),
        editAction('storageclass', 'Edit storage class'),
        editAction('encryption', 'Edit server-side encryption'),
        editAction('metadata', 'Edit metadata'),
        action('tags', 'Edit tags', hasContent),
        {
          ...action('public', 'Make public using ACL', hasContent && !areAclsDisabled),
          disabledReason: areAclsDisabled ? ACLS_DISABLED_REASON : undefined,
        },
      ],
    },
  ]);
}
