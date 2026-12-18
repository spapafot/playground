import type { ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router-dom';

import { BucketGuard } from '../components/BucketGuard';
import { s3Paths } from '../s3-paths';
import type { ObjectRow, ObjectSelectionState } from '../s3-types';
import { useBucketLocation } from '../use-bucket-location';

export interface ObjectSelection {
  bucketName: string;
  /** The folder the objects were selected in. */
  prefix: string;
  rows: ObjectRow[];
  /** Where Cancel and Close go. */
  returnPath: string;
}

function readState(state: unknown): ObjectSelectionState {
  const selection = state as Partial<ObjectSelectionState> | null;
  return {
    rows: Array.isArray(selection?.rows) ? selection.rows : [],
    returnPath: selection?.returnPath,
  };
}

interface ObjectActionPageProps {
  children: (selection: ObjectSelection) => ReactNode;
}

/** A page that acts on the objects selected on the page it was opened from. */
export function ObjectActionPage({ children }: ObjectActionPageProps) {
  const { bucketName, prefix } = useBucketLocation();
  const { rows, returnPath = s3Paths.folder(bucketName, prefix) } = readState(useLocation().state);

  // The selection travels in router state, which a reload or a pasted link does not carry.
  if (rows.length === 0) {
    return <Navigate to={s3Paths.folder(bucketName, prefix)} replace />;
  }

  return (
    <BucketGuard bucketName={bucketName}>
      {() => children({ bucketName, prefix, rows, returnPath })}
    </BucketGuard>
  );
}
