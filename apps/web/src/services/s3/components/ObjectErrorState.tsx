import { isNotFound, type ApiError } from '../../../api/client';
import { NotFoundState } from '../../../components/NotFoundState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { getParentPrefix } from '../s3-format';
import { s3Paths } from '../s3-paths';
import type { ObjectRef } from '../s3-types';

/** HeadObject answers so for a delete marker, which has no content to show. */
const HTTP_METHOD_NOT_ALLOWED = 405;

interface ObjectErrorStateProps {
  bucketName: string;
  object: ObjectRef;
  error: ApiError;
  onRetry: () => void;
}

/** Why a page about one object can't show it. */
export function ObjectErrorState({ bucketName, object, error, onRetry }: ObjectErrorStateProps) {
  const backLink = {
    backHref: s3Paths.folder(bucketName, getParentPrefix(object.key)),
    backText: 'View the folder',
  };
  if (error.status === HTTP_METHOD_NOT_ALLOWED) {
    return (
      <NotFoundState
        title="Delete marker"
        message={`This version of "${object.key}" is a delete marker, which has no content.`}
        {...backLink}
      />
    );
  }
  if (isNotFound(error)) {
    return (
      <NotFoundState
        title="Object not found"
        message={`The object "${object.key}" does not exist in the bucket "${bucketName}".`}
        {...backLink}
      />
    );
  }
  return <ResourceErrorAlert error={error} resourceLabel="object" onRetry={onRetry} />;
}
