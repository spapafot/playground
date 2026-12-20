import Button from '@cloudscape-design/components/button';
import SpaceBetween from '@cloudscape-design/components/space-between';
import StatusIndicator from '@cloudscape-design/components/status-indicator';
import type { TableProps } from '@cloudscape-design/components/table';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { DeleteResourceModal } from '../../../components/DeleteResourceModal';
import { InfoLink } from '../../../components/InfoLink';
import { ResourceTable } from '../../../components/ResourceTable';
import { RouterLink } from '../../../components/RouterLink';
import { formatIamDate } from '../iam-format';
import { iamPaths } from '../iam-paths';
import type { Analyzer } from './access-analyzer-api';
import {
  formatAnalysisType,
  formatAnalyzerStatus,
  formatZoneOfTrust,
} from './access-analyzer-format';
import { useAnalyzers, useDeleteAnalyzer } from './access-analyzer-queries';

export function AnalyzerStatus({ status }: { status: string }) {
  const type = status === 'ACTIVE' ? 'success' : status === 'FAILED' ? 'error' : 'pending';
  return <StatusIndicator type={type}>{formatAnalyzerStatus(status)}</StatusIndicator>;
}

const COLUMN_DEFINITIONS: TableProps.ColumnDefinition<Analyzer>[] = [
  {
    id: 'name',
    header: 'Name',
    cell: (analyzer) => (
      <RouterLink href={iamPaths.analyzer(analyzer.name)}>{analyzer.name}</RouterLink>
    ),
    sortingField: 'name',
    isRowHeader: true,
  },
  {
    id: 'analysis',
    header: 'Analysis',
    cell: (analyzer) => formatAnalysisType(analyzer.type),
    sortingField: 'type',
  },
  {
    id: 'zoneOfTrust',
    header: 'Zone of trust',
    cell: (analyzer) => formatZoneOfTrust(analyzer.type),
  },
  {
    id: 'status',
    header: 'Status',
    cell: (analyzer) => <AnalyzerStatus status={analyzer.status} />,
  },
  {
    id: 'createdAt',
    header: 'Created',
    cell: (analyzer) => formatIamDate(analyzer.createdAt),
    sortingField: 'createdAt',
  },
];

/** "Analyzer settings": the account's analyzers. Built without a capture. */
export function AnalyzerSettingsPage() {
  const navigate = useNavigate();
  const query = useAnalyzers();
  const deletion = useDeleteAnalyzer();
  // The analyzer stays in state, so the success message survives the list refresh
  const [deleting, setDeleting] = useState<Analyzer | null>(null);
  const openCreate = () => navigate(iamPaths.createAnalyzer);

  return (
    <>
      <ResourceTable
        title="Analyzers"
        description="An analyzer monitors the resources in its zone of trust. Resource analysis with external access shows the resources shared with principals outside it."
        info={<InfoLink topic="Analyzers" />}
        query={query}
        columnDefinitions={COLUMN_DEFINITIONS}
        getKey={({ arn }) => arn}
        getName={({ name }) => name}
        getSearchTexts={({ name, type }) => [name, formatAnalysisType(type)]}
        emptyTitle="No analyzers"
        emptyDescription="Create an analyzer to find resources shared outside your account."
        emptyAction={<Button onClick={openCreate}>Create analyzer</Button>}
        isSelectable
        renderActions={(selected) => (
          <SpaceBetween direction="horizontal" size="xs">
            <Button disabled={!selected} onClick={() => selected && setDeleting(selected)}>
              Delete
            </Button>
            <Button variant="primary" onClick={openCreate}>
              Create analyzer
            </Button>
          </SpaceBetween>
        )}
      />
      {deleting && (
        <DeleteResourceModal
          resourceType="analyzer"
          name={deleting.name}
          deletion={deletion}
          variables={deleting.name}
          onDismiss={() => setDeleting(null)}
        >
          Its findings and archive rules are deleted with it.
        </DeleteResourceModal>
      )}
    </>
  );
}
