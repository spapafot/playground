import Button from '@cloudscape-design/components/button';
import type { TableProps } from '@cloudscape-design/components/table';
import { useNavigate } from 'react-router-dom';

import { ResourceTable } from '../../../components/ResourceTable';
import { RouterLink } from '../../../components/RouterLink';
import { formatDateTime } from '../../../utils/format';
import { StatusCell } from '../identity-memory/components/StatusCell';
import { ConfigurationActions } from './ConfigurationActions';
import { evaluationStatus, executionStatus } from './evaluations-format';
import { evaluationPaths } from './evaluations-paths';
import { useEvaluationConfigurations } from './evaluations-queries';
import type { EvaluationConfigurationSummary } from './evaluations-types';
import { CONFIGURATION_LIMITATION } from './limitations';

const COLUMNS: TableProps.ColumnDefinition<EvaluationConfigurationSummary>[] = [
  {
    id: 'name',
    header: 'Name',
    cell: ({ id, name }) => (
      <RouterLink href={evaluationPaths.configuration(id)}>{name}</RouterLink>
    ),
    sortingField: 'name',
    isRowHeader: true,
    width: 340,
  },
  {
    id: 'status',
    header: 'Status',
    cell: ({ status }) => <StatusCell status={evaluationStatus(status)} />,
    sortingField: 'status',
    width: 160,
  },
  {
    id: 'executionStatus',
    header: 'Execution status',
    cell: ({ isEnabled }) => <StatusCell status={executionStatus(isEnabled)} />,
    sortingField: 'isEnabled',
    width: 180,
  },
  {
    id: 'createdAt',
    header: 'Created',
    cell: ({ createdAt }) => formatDateTime(createdAt),
    sortingField: 'createdAt',
  },
];

export function ConfigurationsTable() {
  const navigate = useNavigate();
  return (
    <ResourceTable
      title="Evaluation configurations"
      description={CONFIGURATION_LIMITATION}
      variant="container"
      query={useEvaluationConfigurations()}
      columnDefinitions={COLUMNS}
      getKey={({ id }) => id}
      getName={({ name }) => name}
      getSearchTexts={({ id, name }) => [id, name]}
      emptyTitle="No evaluations available"
      emptyDescription=""
      defaultSorting={{ columnId: 'createdAt', isDescending: true }}
      isSelectable
      renderActions={(selected) => (
        <ConfigurationActions configuration={selected}>
          <Button variant="primary" onClick={() => navigate(evaluationPaths.createConfiguration)}>
            Create evaluation configuration
          </Button>
        </ConfigurationActions>
      )}
    />
  );
}
