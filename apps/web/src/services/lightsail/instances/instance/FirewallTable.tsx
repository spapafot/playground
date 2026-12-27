import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table from '@cloudscape-design/components/table';
import { useState } from 'react';

import { DoubleClickGuard } from '../../../../components/DoubleClickGuard';
import { EmptyState } from '../../../../components/EmptyState';
import { useNotifications, useReportError } from '../../../../shell/notifications';
import { usePutPorts } from '../instances-queries';
import type { FirewallRule } from '../instances-types';
import {
  applicationOf,
  type FirewallFamily,
  formatPorts,
  formatProtocol,
  formatSources,
  type KeyedFirewallRow,
  keyedRowsFor,
  replaceRows,
} from './firewall-rules';
import { FirewallRuleEditor } from './FirewallRuleEditor';

interface FirewallTableProps {
  instanceName: string;
  family: FirewallFamily;
  /** Every rule of the instance, those of the other family too. */
  rules: readonly FirewallRule[];
  isLoading: boolean;
}

/** The open dialog: its row, null for a new one, and the rules that it was opened with. */
interface Editing {
  row: KeyedFirewallRow | null;
  rules: readonly FirewallRule[];
}

/**
 * The "IPv4 Firewall" or "IPv6 Firewall" table (built without a capture). PutInstancePublicPorts
 * replaces every rule, so a save sends all of them with those that the user started from, and
 * the API applies the difference.
 */
export function FirewallTable({ instanceName, family, rules, isLoading }: FirewallTableProps) {
  const putPorts = usePutPorts();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const [editing, setEditing] = useState<Editing | null>(null);
  const rows = keyedRowsFor(rules, family);
  const familyLabel = family === 'ipv4' ? 'IPv4' : 'IPv6';
  const failureHeader = `Failed to update the ${familyLabel} firewall`;
  const selectedRow = rows.find((row) => row.key === selectedKey);

  function openDialog(row: KeyedFirewallRow | null): void {
    setEditing({ row, rules });
  }

  function deleteSelected(): void {
    if (!selectedRow) return;
    putPorts.mutate(
      {
        name: instanceName,
        ports: replaceRows(
          rules,
          family,
          rows.filter((row) => row.key !== selectedRow.key),
        ),
        loaded: replaceRows(rules, family, rows),
      },
      {
        onSuccess: () => {
          notify({
            type: 'success',
            content: `Deleted the ${applicationOf(selectedRow).label} rule of ${instanceName}.`,
          });
        },
        onError: (error) => reportError(error, failureHeader),
      },
    );
  }

  return (
    <>
      <Table
        items={rows}
        loading={isLoading}
        loadingText="Loading firewall rules"
        trackBy="key"
        selectionType="single"
        selectedItems={selectedRow ? [selectedRow] : []}
        onSelectionChange={({ detail }) => setSelectedKey(detail.selectedItems[0]?.key ?? null)}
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
                <DoubleClickGuard>
                  <Button
                    disabled={!selectedRow}
                    loading={putPorts.isPending}
                    onClick={deleteSelected}
                  >
                    Delete
                  </Button>
                </DoubleClickGuard>
                <Button
                  disabled={!selectedRow}
                  onClick={() => selectedRow && openDialog(selectedRow)}
                >
                  Edit
                </Button>
                <Button onClick={() => openDialog(null)}>Add rule</Button>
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
            action={<Button onClick={() => openDialog(null)}>Add rule</Button>}
          />
        }
      />
      {editing && (
        <FirewallRuleEditor
          instanceName={instanceName}
          family={family}
          row={editing.row}
          rules={editing.rules}
          failureHeader={failureHeader}
          onDismiss={() => setEditing(null)}
        />
      )}
    </>
  );
}
