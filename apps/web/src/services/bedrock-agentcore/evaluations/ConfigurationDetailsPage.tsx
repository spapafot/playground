import Alert from '@cloudscape-design/components/alert';
import Box from '@cloudscape-design/components/box';
import Container from '@cloudscape-design/components/container';
import ContentLayout from '@cloudscape-design/components/content-layout';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table from '@cloudscape-design/components/table';
import { useNavigate, useParams } from 'react-router-dom';

import { isNotFound } from '../../../api/client';
import { CopyableValue } from '../../../components/CopyableValue';
import { LoadingState } from '../../../components/LoadingState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { RouterLink } from '../../../components/RouterLink';
import { EMPTY_VALUE } from '../../../config';
import { formatDateTime } from '../../../utils/format';
import { StatusCell } from '../identity-memory/components/StatusCell';
import { formatOptional } from '../identity-memory/identity-memory-format';
import { ConfigurationActions } from './ConfigurationActions';
import { ConfigurationNotFound } from './ConfigurationNotFound';
import {
  evaluationStatus,
  executionStatus,
  FILTER_OPERATOR_LABELS,
  formatOtherSettings,
  isDeletedEvaluator,
  isProvidedEvaluator,
} from './evaluations-format';
import { evaluationPaths } from './evaluations-paths';
import { useEvaluationConfiguration, useEvaluators } from './evaluations-queries';
import type { EvaluationConfiguration } from './evaluations-types';
import { CONFIGURATION_LIMITATION } from './limitations';

const DEFAULT_SESSION_TIMEOUT = '15 minutes (default)';

function Lines({ values }: { values: readonly string[] }) {
  if (values.length === 0) return EMPTY_VALUE;
  return values.map((value) => <div key={value}>{value}</div>);
}

function EvaluatorName({ id }: { id: string }) {
  const { data: evaluators } = useEvaluators();
  if (isProvidedEvaluator(id)) return id;
  if (isDeletedEvaluator(id, evaluators)) return `${id} (deleted)`;
  return <RouterLink href={evaluationPaths.evaluator(id)}>{id}</RouterLink>;
}

function Evaluators({ ids }: { ids: readonly string[] }) {
  if (ids.length === 0) return EMPTY_VALUE;
  return ids.map((id) => (
    <div key={id}>
      <EvaluatorName id={id} />
    </div>
  ));
}

function Details({ configuration }: { configuration: EvaluationConfiguration }) {
  return (
    <Container header={<Header variant="h2">Configuration details</Header>}>
      <KeyValuePairs
        columns={3}
        items={[
          { label: 'Configuration ID', value: configuration.id },
          { label: 'ARN', value: <CopyableValue label="ARN" value={configuration.arn} /> },
          {
            label: 'Status',
            value: <StatusCell status={evaluationStatus(configuration.status)} />,
          },
          {
            label: 'Execution status',
            value: <StatusCell status={executionStatus(configuration.isEnabled)} />,
          },
          { label: 'Description', value: formatOptional(configuration.description) },
          { label: 'Service role ARN', value: formatOptional(configuration.roleArn) },
          { label: 'Created', value: formatDateTime(configuration.createdAt) },
          { label: 'Last updated', value: formatDateTime(configuration.updatedAt) },
          {
            label: 'Results log group',
            value: formatOptional(configuration.outputLogGroupName),
          },
        ]}
      />
    </Container>
  );
}

function DataSource({ configuration }: { configuration: EvaluationConfiguration }) {
  const { samplingPercentage, sessionTimeoutMinutes, otherSettings } = configuration;
  return (
    <Container header={<Header variant="h2">Data source and evaluators</Header>}>
      <SpaceBetween size="l">
        <KeyValuePairs
          columns={3}
          items={[
            { label: 'Service name', value: <Lines values={configuration.serviceNames} /> },
            { label: 'Log group names', value: <Lines values={configuration.logGroupNames} /> },
            {
              label: 'Log group name prefixes',
              value: <Lines values={configuration.logGroupNamePrefixes} />,
            },
            { label: 'Evaluators', value: <Evaluators ids={configuration.evaluatorIds} /> },
            {
              label: 'Sampling percentage',
              value: samplingPercentage === null ? EMPTY_VALUE : `${samplingPercentage}%`,
            },
            {
              label: 'Session timeout',
              value:
                sessionTimeoutMinutes === null
                  ? DEFAULT_SESSION_TIMEOUT
                  : `${sessionTimeoutMinutes} minutes`,
            },
          ]}
        />
        {otherSettings.length > 0 && (
          <Box color="text-body-secondary">
            Other settings: {formatOtherSettings(otherSettings)}
          </Box>
        )}
      </SpaceBetween>
    </Container>
  );
}

function FiltersTable({ filters }: Pick<EvaluationConfiguration, 'filters'>) {
  return (
    <Table
      items={filters}
      ariaLabels={{ tableLabel: 'Filters' }}
      header={
        <Header variant="h2" counter={`(${filters.length})`}>
          Filters
        </Header>
      }
      columnDefinitions={[
        { id: 'key', header: 'Key', cell: ({ key }) => key, isRowHeader: true },
        {
          id: 'operator',
          header: 'Operator',
          cell: ({ operator }) => FILTER_OPERATOR_LABELS[operator] ?? operator,
        },
        { id: 'value', header: 'Value', cell: ({ value }) => String(value) },
      ]}
      empty="No filters"
    />
  );
}

/** Built without a capture. */
export function ConfigurationDetailsPage() {
  const { configurationId = '' } = useParams();
  const navigate = useNavigate();
  const { data: configuration, error, refetch } = useEvaluationConfiguration(configurationId);

  if (isNotFound(error)) return <ConfigurationNotFound id={configurationId} />;

  function renderContent() {
    if (error) {
      return (
        <ResourceErrorAlert
          error={error}
          resourceLabel="evaluation configuration"
          onRetry={() => void refetch()}
        />
      );
    }
    if (!configuration) return <LoadingState text="Loading evaluation configuration" />;
    return (
      <SpaceBetween size="l">
        {configuration.failureReason && (
          <Alert type="error" header="The service could not set up this configuration">
            {configuration.failureReason}
          </Alert>
        )}
        <Details configuration={configuration} />
        <DataSource configuration={configuration} />
        <FiltersTable filters={configuration.filters} />
      </SpaceBetween>
    );
  }

  return (
    <ContentLayout
      header={
        <Header
          variant="h1"
          description={CONFIGURATION_LIMITATION}
          actions={
            <ConfigurationActions
              configuration={configuration}
              onDeleted={() => navigate(evaluationPaths.tab('evaluation-configurations'))}
            />
          }
        >
          {configuration?.name ?? configurationId}
        </Header>
      }
    >
      {renderContent()}
    </ContentLayout>
  );
}
