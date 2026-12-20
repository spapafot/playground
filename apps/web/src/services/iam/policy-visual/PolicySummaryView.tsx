import Box from '@cloudscape-design/components/box';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table, { type TableProps } from '@cloudscape-design/components/table';

import { LoadingState } from '../../../components/LoadingState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { usePolicyActionCatalog } from './policy-actions-api';
import { countServices, type SummaryRow, summarizePolicy } from './policy-summary-model';

function Lines({ lines }: { lines: string[] }) {
  return (
    <SpaceBetween size="xxxs">
      {lines.map((line, index) => (
        // A policy can repeat a resource or a condition, so the text alone is not a unique key
        <Box key={`${index}-${line}`}>{line}</Box>
      ))}
    </SpaceBetween>
  );
}

const COLUMN_DEFINITIONS: TableProps.ColumnDefinition<SummaryRow>[] = [
  { id: 'service', header: 'Service', cell: (row) => row.service, isRowHeader: true },
  { id: 'accessLevel', header: 'Access level', cell: (row) => <Lines lines={row.accessLevel} /> },
  { id: 'resource', header: 'Resource', cell: (row) => <Lines lines={row.resources} /> },
  { id: 'condition', header: 'Request condition', cell: (row) => <Lines lines={row.conditions} /> },
];

function SummaryTable({
  effect,
  rows,
  catalogSize,
}: {
  effect: string;
  rows: SummaryRow[];
  catalogSize: number;
}) {
  const title = `${effect} (${countServices(rows, catalogSize)} of ${catalogSize} services)`;
  return (
    <Table
      variant="embedded"
      items={rows}
      columnDefinitions={COLUMN_DEFINITIONS}
      wrapLines
      ariaLabels={{ tableLabel: title }}
      header={<Header variant="h3">{title}</Header>}
    />
  );
}

/** The console's Summary of a policy: services, access levels, resources and conditions. */
export function PolicySummaryView({ document }: { document: string }) {
  const { data: catalog, error, isPending, refetch } = usePolicyActionCatalog();
  if (error) {
    return (
      <ResourceErrorAlert
        error={error}
        resourceLabel="service actions"
        onRetry={() => void refetch()}
      />
    );
  }
  if (isPending) return <LoadingState text="Loading the policy summary" />;
  const summary = summarizePolicy(document, catalog);
  if (!summary) return <Box>The policy document is not valid JSON, so it has no summary.</Box>;
  return (
    <SpaceBetween size="l">
      <SummaryTable effect="Allow" rows={summary.allow} catalogSize={summary.catalogSize} />
      {summary.deny.length > 0 && (
        <SummaryTable effect="Deny" rows={summary.deny} catalogSize={summary.catalogSize} />
      )}
    </SpaceBetween>
  );
}
