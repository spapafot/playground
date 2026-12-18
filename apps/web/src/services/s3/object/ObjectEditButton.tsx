import Button from '@cloudscape-design/components/button';
import { useNavigate } from 'react-router-dom';

import { supportsObjectAction } from '../directory-buckets/directory-bucket-objects';
import { getParentPrefix, toFileRow } from '../s3-format';
import { type ObjectActionId, s3Paths } from '../s3-paths';
import type { ObjectDetail, ObjectRef, ObjectSelectionState } from '../s3-types';

interface ObjectEditButtonProps {
  bucketName: string;
  objectRef: ObjectRef;
  object: ObjectDetail;
  actionId: ObjectActionId;
  /** What the button edits, for screen readers. */
  settingName: string;
  /** Editing by copy makes a new version, so it can't change an older one. */
  editsVersions?: boolean;
  text?: string;
}

/**
 * Opens an object action page for the object of the page and comes back afterwards. Nothing is
 * shown when the bucket can't carry out the action.
 */
export function ObjectEditButton({
  bucketName,
  objectRef,
  object,
  actionId,
  settingName,
  editsVersions = false,
  text = 'Edit',
}: ObjectEditButtonProps) {
  const navigate = useNavigate();
  const isBlocked = objectRef.versionId !== undefined && !editsVersions;

  if (!supportsObjectAction(bucketName, actionId)) return null;

  function openPage(): void {
    const state: ObjectSelectionState = {
      rows: [toFileRow(object, objectRef.versionId)],
      returnPath: s3Paths.object(bucketName, objectRef),
    };
    navigate(s3Paths.objectAction(bucketName, actionId, getParentPrefix(object.key)), { state });
  }

  return (
    <Button
      ariaLabel={`${text} ${settingName}`}
      disabled={isBlocked}
      disabledReason={isBlocked ? "The settings of a version can't be edited." : undefined}
      onClick={openPage}
    >
      {text}
    </Button>
  );
}
