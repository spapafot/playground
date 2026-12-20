import Button from '@cloudscape-design/components/button';
import FormField from '@cloudscape-design/components/form-field';
import SegmentedControl from '@cloudscape-design/components/segmented-control';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import type { TableProps } from '@cloudscape-design/components/table';
import type { ReactNode } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';

import { EmptyState } from '../../../components/EmptyState';
import { InfoLink } from '../../../components/InfoLink';
import { LoadingState } from '../../../components/LoadingState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { ResourceTable } from '../../../components/ResourceTable';
import { RouterLink } from '../../../components/RouterLink';
import { formatIamDate } from '../iam-format';
import { iamPaths } from '../iam-paths';
import type { Finding, FindingStatus as FindingStatusValue } from './access-analyzer-api';
import {
  formatActions,
  formatPrincipal,
  formatSources,
  isExternalAccessAnalyzer,
} from './access-analyzer-format';
import { useAnalyzers, useFindings } from './access-analyzer-queries';
import { FindingStatus } from './FindingStatus';

const ANALYZER_PARAM = 'analyzer';
const STATUS_PARAM = 'status';
const ALL_STATUSES = 'ALL';
const STATUS_OPTIONS = [
  { id: 'ACTIVE', text: 'Active' },
  { id: 'ARCHIVED', text: 'Archived' },
  { id: 'RESOLVED', text: 'Resolved' },
  { id: ALL_STATUSES, text: 'All' },
];

function columnDefinitions(analyzerName: string): TableProps.ColumnDefinition<Finding>[] {
  return [
    {
      id: 'id',
      header: 'Finding ID',
      cell: (finding) => (
        <RouterLink href={iamPaths.finding(analyzerName, finding.id)}>{finding.id}</RouterLink>
      ),
      isRowHeader: true,
    },
    {
      id: 'resource',
      header: 'Resource',
      cell: (finding) => finding.resource,
      sortingField: 'resource',
    },
    {
      id: 'resourceType',
      header: 'Resource type',
      cell: (finding) => finding.resourceType,
      sortingField: 'resourceType',
    },
    {
      id: 'principal',
      header: 'External principal',
      cell: (finding) => formatPrincipal(finding.principal),
    },
    { id: 'actions', header: 'Actions', cell: formatActions },
    { id: 'sources', header: 'Shared through', cell: (finding) => formatSources(finding.sources) },
    {
      id: 'updatedAt',
      header: 'Updated',
      cell: (finding) => formatIamDate(finding.updatedAt),
      sortingField: 'updatedAt',
    },
    {
      id: 'status',
      header: 'Status',
      cell: (finding) => <FindingStatus status={finding.status} />,
    },
  ];
}

function FindingsTable({
  analyzerName,
  analyzerSelect,
}: {
  analyzerName: string;
  analyzerSelect: ReactNode;
}) {
  const [searchParams, setSearchParams] = useSearchParams();
  const requestedStatus = searchParams.get(STATUS_PARAM) ?? 'ACTIVE';
  const statusId = STATUS_OPTIONS.some(({ id }) => id === requestedStatus)
    ? requestedStatus
    : 'ACTIVE';
  const status = statusId === ALL_STATUSES ? undefined : (statusId as FindingStatusValue);
  const query = useFindings(analyzerName, status);

  function setStatus(nextStatus: string): void {
    setSearchParams(
      (current) => {
        const next = new URLSearchParams(current);
        next.set(STATUS_PARAM, nextStatus);
        return next;
      },
      { replace: true },
    );
  }

  return (
    <ResourceTable
      title="Findings"
      description="Each finding is a resource in your zone of trust that a principal outside it can use."
      info={<InfoLink topic="Findings" />}
      query={query}
      columnDefinitions={columnDefinitions(analyzerName)}
      getKey={({ id }) => id}
      getName={({ id }) => id}
      getSearchTexts={(finding) => [
        finding.id,
        finding.resource,
        finding.resourceType,
        formatPrincipal(finding.principal),
      ]}
      emptyTitle="No findings"
      emptyDescription="No resource in the zone of trust is shared outside it with this status."
      filters={
        <SpaceBetween direction="horizontal" size="xs">
          {analyzerSelect}
          <SegmentedControl
            label="Status"
            selectedId={statusId}
            options={STATUS_OPTIONS}
            onChange={({ detail }) => setStatus(detail.selectedId)}
          />
        </SpaceBetween>
      }
    />
  );
}

/** "Resource analysis": the findings of an external access analyzer. Built without a capture. */
export function ResourceAnalysisPage() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { data: analyzers, error, isPending, refetch } = useAnalyzers();
  if (error) {
    return (
      <ResourceErrorAlert error={error} resourceLabel="analyzers" onRetry={() => void refetch()} />
    );
  }
  if (isPending) return <LoadingState text="Loading analyzers" />;

  const externalAnalyzers = analyzers.filter(({ type }) => isExternalAccessAnalyzer(type));
  const requestedName = searchParams.get(ANALYZER_PARAM);
  const selected =
    externalAnalyzers.find(({ name }) => name === requestedName) ?? externalAnalyzers[0];
  if (!selected) {
    return (
      <EmptyState
        title="No analyzer with external access analysis"
        description="Create an analyzer to find the resources shared outside your account or organization."
        action={<Button onClick={() => navigate(iamPaths.createAnalyzer)}>Create analyzer</Button>}
      />
    );
  }

  const options = externalAnalyzers.map(({ name }) => ({ value: name, label: name }));
  const analyzerSelect = (
    <FormField label="Analyzer">
      <Select
        selectedOption={{ value: selected.name, label: selected.name }}
        options={options}
        onChange={({ detail }) =>
          setSearchParams(
            (current) => {
              const next = new URLSearchParams(current);
              next.set(ANALYZER_PARAM, detail.selectedOption.value ?? '');
              return next;
            },
            { replace: true },
          )
        }
      />
    </FormField>
  );
  return (
    <FindingsTable
      key={selected.name}
      analyzerName={selected.name}
      analyzerSelect={analyzerSelect}
    />
  );
}
