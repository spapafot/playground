import Table, { type TableProps } from '@cloudscape-design/components/table';
import type { ReactNode } from 'react';

import { EMPTY_VALUE } from '../../../../config';
import type { FileSystem } from '../runtime-types';
import { formatFileSystemSource, formatFileSystemType } from './file-systems';

interface FileSystemsTableProps {
  fileSystems: readonly FileSystem[];
  variant: TableProps.Variant;
  header?: ReactNode;
  /** Adds the column "Action" of the form. */
  onRemove?: (fileSystem: FileSystem) => ReactNode;
}

/** The file systems of an agent, in its form and on its page. */
export function FileSystemsTable({
  fileSystems,
  variant,
  header,
  onRemove,
}: FileSystemsTableProps) {
  const columns: TableProps.ColumnDefinition<FileSystem>[] = [
    {
      id: 'type',
      header: 'Filesystem type',
      cell: ({ type }) => formatFileSystemType(type),
    },
    {
      id: 'mountPath',
      header: 'Mount path',
      cell: ({ mountPath }) => mountPath,
      isRowHeader: true,
    },
    {
      id: 'source',
      header: 'Source',
      cell: (fileSystem) => formatFileSystemSource(fileSystem) || EMPTY_VALUE,
    },
    ...(onRemove ? [{ id: 'action', header: 'Action', cell: onRemove }] : []),
  ];
  return (
    <Table
      items={fileSystems}
      trackBy="mountPath"
      variant={variant}
      wrapLines
      ariaLabels={{ tableLabel: 'Filesystems' }}
      header={header}
      empty="No filesystems added."
      columnDefinitions={columns}
    />
  );
}
