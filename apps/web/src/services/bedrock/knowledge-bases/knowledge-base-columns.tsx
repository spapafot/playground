import StatusIndicator from '@cloudscape-design/components/status-indicator';
import type { TableProps } from '@cloudscape-design/components/table';
import type { ReactNode } from 'react';

import { formatDateTime } from '../../../utils/format';
import {
  countOrEmpty,
  formatKnowledgeBaseType,
  knowledgeBaseStatus,
} from './knowledge-bases-format';
import type { KnowledgeBaseSummary } from './knowledge-bases-types';

type KnowledgeBaseColumn = TableProps.ColumnDefinition<KnowledgeBaseSummary>;

const COLUMNS_AFTER_NAME: KnowledgeBaseColumn[] = [
  {
    id: 'status',
    header: 'Status',
    cell: (knowledgeBase) => {
      const status = knowledgeBaseStatus(knowledgeBase.status);
      return <StatusIndicator type={status.type}>{status.label}</StatusIndicator>;
    },
    sortingField: 'status',
  },
  {
    id: 'type',
    header: 'Type',
    cell: (knowledgeBase) => formatKnowledgeBaseType(knowledgeBase.type),
    sortingField: 'type',
  },
  {
    id: 'dataSources',
    header: 'Data sources',
    cell: (knowledgeBase) => knowledgeBase.dataSourceCount,
    sortingField: 'dataSourceCount',
  },
  {
    id: 'createdAt',
    header: 'Creation time',
    cell: (knowledgeBase) => formatDateTime(knowledgeBase.createdAt),
    sortingField: 'createdAt',
  },
  {
    id: 'lastSyncedAt',
    header: 'Last sync date',
    cell: (knowledgeBase) => formatDateTime(knowledgeBase.lastSyncedAt),
    sortingField: 'lastSyncedAt',
  },
  {
    id: 'lastSyncWarnings',
    header: 'Last sync warnings',
    cell: (knowledgeBase) => countOrEmpty(knowledgeBase.lastSyncWarningCount),
    sortingField: 'lastSyncWarningCount',
  },
];

/** The columns of the list and of the "Add Managed KB" dialog, which has no links. */
export function knowledgeBaseColumns(
  nameCell: (knowledgeBase: KnowledgeBaseSummary) => ReactNode,
): KnowledgeBaseColumn[] {
  return [
    { id: 'name', header: 'Name', cell: nameCell, sortingField: 'name', isRowHeader: true },
    ...COLUMNS_AFTER_NAME,
  ];
}
