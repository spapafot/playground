import type { ReactNode } from 'react';

import { QueryGate } from '../components/QueryGate';
import { toObjectRef } from '../s3-format';
import { useObject } from '../s3-queries';
import type { FileRow, ObjectDetail } from '../s3-types';
import type { ObjectSelection } from './ObjectActionPage';

function LoadedObject({
  bucketName,
  row,
  children,
}: {
  bucketName: string;
  row: FileRow;
  children: (object: ObjectDetail) => ReactNode;
}) {
  return (
    <QueryGate query={useObject(bucketName, toObjectRef(row))} resourceLabel="object">
      {children}
    </QueryGate>
  );
}

interface SingleObjectLoaderProps {
  selection: ObjectSelection;
  /** Receives the object when exactly one was selected, so a form can start from its values. */
  children: (object: ObjectDetail | null) => ReactNode;
}

export function SingleObjectLoader({ selection, children }: SingleObjectLoaderProps) {
  const [row] = selection.rows;
  if (selection.rows.length === 1 && row?.kind === 'file') {
    return (
      <LoadedObject bucketName={selection.bucketName} row={row}>
        {children}
      </LoadedObject>
    );
  }
  return <>{children(null)}</>;
}
