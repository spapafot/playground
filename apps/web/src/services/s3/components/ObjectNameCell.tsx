import Icon from '@cloudscape-design/components/icon';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { RouterLink } from '../../../components/RouterLink';
import { toObjectRef } from '../s3-format';
import { s3Paths } from '../s3-paths';
import type { ObjectRow } from '../s3-types';

interface ObjectNameCellProps {
  bucketName: string;
  row: ObjectRow;
  /** Keeps "Show versions" on in the folder a folder row opens. */
  showsVersions?: boolean;
}

/** Folder or file icon plus the name; folders open the folder, files open the object page. */
export function ObjectNameCell({ bucketName, row, showsVersions = false }: ObjectNameCellProps) {
  const isFolder = row.kind === 'folder';
  const isDeleteMarker = row.kind === 'file' && row.version?.isDeleteMarker;
  const href =
    row.kind === 'folder'
      ? s3Paths.folder(bucketName, row.key, showsVersions)
      : s3Paths.object(bucketName, toObjectRef(row));
  return (
    <SpaceBetween direction="horizontal" size="xs" alignItems="center">
      <Icon name={isFolder ? 'folder' : 'file'} alt={isFolder ? 'Folder' : 'File'} />
      {/* A delete marker has no object page to open. SpaceBetween needs an element, not text. */}
      {isDeleteMarker ? <span>{row.name}</span> : <RouterLink href={href}>{row.name}</RouterLink>}
    </SpaceBetween>
  );
}
