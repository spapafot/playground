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
  const location = useLocation();
  const { rows, returnPath = s3Paths.folder(bucketName, prefix) } = readState(location.state);

  // The selection travels in router state, which a reload or a pasted link does not carry.
  if (rows.length === 0) {
    return <Navigate to={s3Paths.folder(bucketName, prefix)} replace />;
  }

  // Every selection has the same address, so the shell cannot tell them apart: without the key, a
  // jump in the browser history would keep the form of the last selection.
  return (
    <BucketGuard key={location.key} bucketName={bucketName}>
      {() => children({ bucketName, prefix, rows, returnPath })}
    </BucketGuard>
  );
}
