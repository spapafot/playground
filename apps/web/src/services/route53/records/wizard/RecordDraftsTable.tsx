import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table, { type TableProps } from '@cloudscape-design/components/table';
import { useState } from 'react';

import type { HostedZone, RoutingPolicy } from '../../route53-types';
import { POLICY_OPTIONS } from '../fields/policy-options';
import type { RecordDraft } from '../record-drafts';
import { toNewRecord } from '../record-form';
import { type RecordRow, textOrDash, toRecordRows } from '../record-rows';
import '../records-table.css';
import { WIZARD_POLICIES } from './wizard-policies';

type DraftRow = RecordRow & { draft: RecordDraft };

const COLUMNS: TableProps.ColumnDefinition<DraftRow>[] = [
  { id: 'name', header: 'Record name', cell: (row) => row.name, isRowHeader: true },
  { id: 'type', header: 'Type', cell: (row) => row.type },
  {
    id: 'target',
    header: 'Value/Route traffic to',
    cell: (row) => <div className="pg-r53-record-value">{textOrDash(row.target)}</div>,
  },
  { id: 'ttl', header: 'TTL (seconds)', cell: (row) => textOrDash(row.ttl) },
];
/** The records of one name and type differ only in these. */
const POLICY_COLUMNS: TableProps.ColumnDefinition<DraftRow>[] = [
  {
    id: 'differentiator',
    header: 'Differentiator',
    cell: (row) => textOrDash(row.differentiator),
  },
  {
    id: 'healthCheckId',
    header: 'Health check ID',
    cell: (row) => textOrDash(row.healthCheckId),
  },
  { id: 'recordId', header: 'Record ID', cell: (row) => textOrDash(row.recordId) },
];

function toDraftRows(drafts: readonly RecordDraft[], zone: HostedZone): DraftRow[] {
  return drafts.flatMap((draft) =>
    toRecordRows([{ ...toNewRecord(draft.values, zone), trafficPolicyInstanceId: null }], []).map(
      (row) => ({ ...row, draft }),
    ),
  );
}

interface RecordDraftsTableProps {
  zone: HostedZone;
  policy: RoutingPolicy;
  drafts: readonly RecordDraft[];
  onDefine: () => void;
  onEdit: (draft: RecordDraft) => void;
  onDelete: (keys: readonly number[]) => void;
}

/** The records that the wizard creates in its last step. */
export function RecordDraftsTable({
  zone,
  policy,
  drafts,
  onDefine,
  onEdit,
  onDelete,
}: RecordDraftsTableProps) {
  const [selectedKeys, setSelectedKeys] = useState<readonly number[]>([]);
  const rows = toDraftRows(drafts, zone);
  const selectedRows = rows.filter(({ draft }) => selectedKeys.includes(draft.key));
  const [firstSelected] = selectedRows;
  const { adjective, description } = WIZARD_POLICIES[policy];
  const policyLabel = POLICY_OPTIONS.find(({ value }) => value === policy)?.label ?? policy;
  const title = `${policyLabel} records to add to ${zone.name}`;
  const defineLabel = `Define ${adjective} record`;

  return (
    <Table
      items={rows}
      columnDefinitions={policy === 'simple' ? COLUMNS : [...COLUMNS, ...POLICY_COLUMNS]}
      selectionType="multi"
      selectedItems={selectedRows}
      onSelectionChange={({ detail }) =>
        setSelectedKeys(detail.selectedItems.map(({ draft }) => draft.key))
      }
      trackBy="key"
      ariaLabels={{
        tableLabel: title,
        selectionGroupLabel: 'Record selection',
        allItemsSelectionLabel: () => 'Select all records',
        itemSelectionLabel: (_selection, row) =>
          `Select ${row.type} record ${row.name}${row.recordId ? ` (${row.recordId})` : ''}`,
      }}
      header={
        <Header
          description={description}
          actions={
            <SpaceBetween direction="horizontal" size="xs">
              <Button
                disabled={selectedRows.length !== 1}
                onClick={() => firstSelected && onEdit(firstSelected.draft)}
              >
                Edit
              </Button>
              <Button
                disabled={selectedRows.length === 0}
                onClick={() => onDelete(selectedRows.map(({ draft }) => draft.key))}
              >
                Delete
              </Button>
              <Button onClick={onDefine}>{defineLabel}</Button>
            </SpaceBetween>
          }
        >
          {title}
        </Header>
      }
      empty={
        <Box textAlign="center" color="inherit" padding={{ vertical: 'm' }}>
          <SpaceBetween size="xs">
            <span>
              Define {adjective} records to this list, then choose <b>Create records</b>.
            </span>
            <Button onClick={onDefine}>{defineLabel}</Button>
          </SpaceBetween>
        </Box>
      }
    />
  );
}
