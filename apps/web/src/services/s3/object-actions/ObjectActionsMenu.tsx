import ButtonDropdown from '@cloudscape-design/components/button-dropdown';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { useCopyText } from '../../../components/use-copy-text';
import { buildObjectUrl, buildS3Uri, toObjectRef } from '../s3-format';
import { type ObjectActionId, s3Paths } from '../s3-paths';
import type { ObjectRef, ObjectRow, ObjectSelectionState } from '../s3-types';
import {
  buildObjectActionItems,
  COPY_URI_ID,
  COPY_URL_ID,
  DOWNLOAD_ID,
  OPEN_ID,
  PRESIGN_ID,
  RENAME_ID,
} from './object-action-items';
import { supportsObjectAction } from '../directory-buckets/directory-bucket-objects';
import { areAclsEnabled } from '../permissions/object-ownership';
import { useBucketPermissions } from '../s3-queries';
import { PresignedUrlModal } from './PresignedUrlModal';

const MAKE_PUBLIC_ID: ObjectActionId = 'public';

/** The object is gone from its page after these, so they lead back to the folder. */
const REMOVING_ACTIONS: ObjectActionId[] = ['delete', 'move'];

interface ObjectActionsMenuProps {
  bucketName: string;
  /** The folder the rows are in. */
  prefix: string;
  rows: readonly ObjectRow[];
  /** "Actions" on tables, "Object actions" on the object page. */
  label: string;
  /** Where the action pages go back to; the folder when it is not set. */
  returnPath?: string;
  /**
   * Where the actions that remove the rows (delete, move) go back to; the folder when it
   * is not set, because an object page would be gone.
   */
  removalReturnPath?: string;
  disabled?: boolean;
}

/** The console's "Actions" menu for the selected objects and folders. */
export function ObjectActionsMenu({
  bucketName,
  prefix,
  rows,
  label,
  returnPath,
  removalReturnPath,
  disabled,
}: ObjectActionsMenuProps) {
  const navigate = useNavigate();
  const copyText = useCopyText();
  const [sharedObject, setSharedObject] = useState<ObjectRef | null>(null);
  const [firstRow] = rows;
  // Directory buckets have no ACLs, so their menu has no "Make public using ACL" to check
  const { data: permissions } = useBucketPermissions(
    bucketName,
    supportsObjectAction(bucketName, MAKE_PUBLIC_ID),
  );
  const ownership = permissions?.ownership;
  const areAclsDisabled = ownership?.status === 'ok' && !areAclsEnabled(ownership.value);

  function openActionPage(actionId: ObjectActionId): void {
    const state: ObjectSelectionState = {
      rows: [...rows],
      returnPath: REMOVING_ACTIONS.includes(actionId) ? removalReturnPath : returnPath,
    };
    navigate(s3Paths.objectAction(bucketName, actionId, prefix), { state });
  }

  function runAction(actionId: string): void {
    if (!firstRow) return;
    switch (actionId) {
      case DOWNLOAD_ID:
      case OPEN_ID:
        // These are links, so the browser handles them.
        return;
      case COPY_URI_ID:
        void copyText('S3 URI', buildS3Uri(bucketName, firstRow.key));
        return;
      case COPY_URL_ID: {
        const url = buildObjectUrl(bucketName, firstRow.key);
        if (url) void copyText('URL', url);
        return;
      }
      case PRESIGN_ID:
        if (firstRow.kind === 'file') setSharedObject(toObjectRef(firstRow));
        return;
      case RENAME_ID:
        navigate(s3Paths.objectSetting(bucketName, 'rename', { key: firstRow.key }));
        return;
      default:
        openActionPage(actionId as ObjectActionId);
    }
  }

  return (
    <>
      <ButtonDropdown
        items={buildObjectActionItems(bucketName, rows, { areAclsDisabled })}
        disabled={disabled}
        onItemClick={({ detail }) => runAction(detail.id)}
      >
        {label}
      </ButtonDropdown>
      {sharedObject && (
        <PresignedUrlModal
          bucketName={bucketName}
          object={sharedObject}
          onDismiss={() => setSharedObject(null)}
        />
      )}
    </>
  );
}
