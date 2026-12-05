import Icon from '@cloudscape-design/components/icon';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { RouterLink } from '../../../components/RouterLink';
import { s3Paths } from '../s3-paths';
import type { ObjectRow } from '../s3-types';

interface ObjectNameCellProps {
  bucketName: string;
  row: ObjectRow;
}

/** Folder or file icon plus the name; folders open the folder, files open the object page. */
export function ObjectNameCell({ bucketName, row }: ObjectNameCellProps) {
  const isFolder = row.kind === 'folder';
  const href = isFolder ? s3Paths.folder(bucketName, row.key) : s3Paths.object(bucketName, row.key);
  return (
    <SpaceBetween direction="horizontal" size="xs" alignItems="center">
      <Icon name={isFolder ? 'folder' : 'file'} alt={isFolder ? 'Folder' : 'File'} />
      <RouterLink href={href}>{row.name}</RouterLink>
    </SpaceBetween>
  );
}
