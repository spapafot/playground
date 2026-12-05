import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table from '@cloudscape-design/components/table';
import { useState } from 'react';

import { EmptyState } from '../../../../components/EmptyState';
import { useNotifications, useReportError } from '../../../../shell/notifications';
import { usePutPorts } from '../instances-queries';
import type { FirewallRule } from '../instances-types';
import {
  applicationOf,
  type FirewallFamily,
  type FirewallRow,
  formatPorts,
  formatProtocol,
  formatSources,
  replaceRows,
  rowsFor,
} from './firewall-rules';
import { FirewallRuleModal } from './FirewallRuleModal';

interface FirewallTableProps {
  instanceName: string;
  family: FirewallFamily;
  /** Every rule of the instance; a save replaces all of them. */
  rules: readonly FirewallRule[];
  isLoading: boolean;
}

interface IndexedRow extends FirewallRow {
  index: number;
}

/**
 * The "IPv4 Firewall" or "IPv6 Firewall" table (built without a capture). Each change saves the
 * whole firewall through PUT ports, because PutInstancePublicPorts replaces every rule.
 */
export function FirewallTable({ instanceName, family, rules, isLoading }: FirewallTableProps) {
  const putPorts = usePutPorts();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const [selected, setSelected] = useState<IndexedRow | null>(null);
  const [editing, setEditing] = useState<IndexedRow | 'new' | null>(null);
  const rows: IndexedRow[] = rowsFor(rules, family).map((row, index) => ({ ...row, index }));
  const familyLabel = family === 'ipv4' ? 'IPv4' : 'IPv6';
  const selectedRow = selected ? rows.find((row) => row.index === selected.index) : undefined;

  function save(nextRows: FirewallRow[], successText: string): void {
    putPorts.mutate(
      { name: instanceName, ports: replaceRows(rules, family, nextRows) },
      {
        onSuccess: () => {
          notify({ type: 'success', content: successText });
          setEditing(null);
          setSelected(null);
        },
        onError: (error) => reportError(error, `Failed to update the ${familyLabel} firewall`),
      },
    );
  }

  function saveRow(row: FirewallRow): void {
    const nextRows: FirewallRow[] =
      editing === 'new' || editing === null
        ? [...rows, row]
        : rows.map((existing) => (existing.index === editing.index ? row : existing));
    save(nextRows, `Saved the ${familyLabel} firewall of ${instanceName}.`);
  }

  function deleteSelected(): void {
    if (!selectedRow) return;
    save(
      rows.filter((row) => row.index !== selectedRow.index),
      `Deleted the ${applicationOf(selectedRow).label} rule of ${instanceName}.`,
    );
  }

  return (
    <>
      <Table
        items={rows}
        loading={isLoading}
        loadingText="Loading firewall rules"
        trackBy="index"
        selectionType="single"
        selectedItems={selectedRow ? [selectedRow] : []}
        onSelectionChange={({ detail }) => setSelected(detail.selectedItems[0] ?? null)}
        ariaLabels={{
          selectionGroupLabel: `${familyLabel} rule selection`,
          itemSelectionLabel: (_selection, row) =>
            `Select ${applicationOf(row).label} ${formatPorts(row)}`,
          tableLabel: `${familyLabel} firewall`,
        }}
        header={
          <Header
            variant="h2"
            counter={`(${rows.length})`}
            description={`Create rules to open ports to the internet, or to a specific ${familyLabel} address or range.`}
            actions={
              <SpaceBetween direction="horizontal" size="xs">
                <Button
                  disabled={!selectedRow}
                  loading={putPorts.isPending}
                  onClick={deleteSelected}
                >
                  Delete
                </Button>
                <Button
                  disabled={!selectedRow}
                  onClick={() => selectedRow && setEditing(selectedRow)}
                >
                  Edit
                </Button>
                <Button onClick={() => setEditing('new')}>Add rule</Button>
              </SpaceBetween>
            }
          >
            {familyLabel} Firewall
          </Header>
        }
        columnDefinitions={[
          {
            id: 'application',
            header: 'Application',
            cell: (row) => applicationOf(row).label,
            isRowHeader: true,
          },
          { id: 'protocol', header: 'Protocol', cell: (row) => formatProtocol(row.protocol) },
          { id: 'ports', header: 'Port or range / Code', cell: (row) => formatPorts(row) },
          {
            id: 'sources',
            header: 'Restricted to',
            cell: (row) => <Box>{formatSources(row, family)}</Box>,
          },
        ]}
        empty={
          <EmptyState
            title="No rules"
            description={`Every port is closed to ${familyLabel} traffic.`}
            action={<Button onClick={() => setEditing('new')}>Add rule</Button>}
          />
        }
      />
      {editing !== null && (
        <FirewallRuleModal
          family={family}
          row={editing === 'new' ? null : editing}
          isSaving={putPorts.isPending}
          onDismiss={() => setEditing(null)}
          onSave={saveRow}
        />
      )}
    </>
  );
}
