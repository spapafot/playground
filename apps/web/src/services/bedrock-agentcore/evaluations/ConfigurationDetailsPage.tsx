import Alert from '@cloudscape-design/components/alert';
import Box from '@cloudscape-design/components/box';
import ColumnLayout from '@cloudscape-design/components/column-layout';
import Container from '@cloudscape-design/components/container';
import ContentLayout from '@cloudscape-design/components/content-layout';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs, {
  type KeyValuePairsProps,
} from '@cloudscape-design/components/key-value-pairs';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table, { type TableProps } from '@cloudscape-design/components/table';
import { useNavigate, useParams } from 'react-router-dom';

import { isNotFound } from '../../../api/client';
import { CopyableValue } from '../../../components/CopyableValue';
import { LoadingState } from '../../../components/LoadingState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { ResourceTable } from '../../../components/ResourceTable';
import { RouterLink } from '../../../components/RouterLink';
import { EMPTY_VALUE } from '../../../config';
import { formatDateTime } from '../../../utils/format';
import { cloudwatchPaths } from '../../cloudwatch/cloudwatch-paths';
import { RoleLink } from '../components/RoleLink';
import { formatList } from '../components/value-lists';
import { StatusCell } from '../identity-memory/components/StatusCell';
import { formatOptional, type StatusDisplay } from '../identity-memory/identity-memory-format';
import { ConfigurationActions } from './ConfigurationActions';
import { ConfigurationNotFound } from './ConfigurationNotFound';
import {
  builtInDescription,
  evaluationStatus,
  executionStatus,
  FILTER_OPERATOR_LABELS,
  formatEvaluatorName,
  formatEvaluatorType,
  formatOtherSettings,
  isBuiltIn,
  isDeletedEvaluator,
  isProvidedEvaluator,
} from './evaluations-format';
import { evaluationPaths } from './evaluations-paths';
import { useEvaluationConfiguration, useEvaluators } from './evaluations-queries';
import type { EvaluationConfiguration, EvaluatorSummary } from './evaluations-types';
import { CONFIGURATION_LIMITATION } from './limitations';

const DEFAULT_SESSION_TIMEOUT = '15 minutes (default)';

function LogGroupLink({ name }: { name: string }) {
  return <RouterLink href={cloudwatchPaths.logGroup(name)}>{name}</RouterLink>;
}

/** "Enabled" or "Disabled" once the service is done with the last change. */
function statusOf({ status, isEnabled }: EvaluationConfiguration): StatusDisplay | null {
  return status === 'ACTIVE' ? executionStatus(isEnabled) : evaluationStatus(status);
}

function GeneralInformation({ configuration }: { configuration: EvaluationConfiguration }) {
  const { logGroupNames, logGroupNamePrefixes, outputLogGroupName, otherSettings } = configuration;
  const { samplingPercentage, sessionTimeoutMinutes } = configuration;
  // The console fills one column after the other
  const columns: KeyValuePairsProps.Item[][] = [
    [
      { label: 'Evaluation name', value: configuration.name },
      { label: 'Status', value: <StatusCell status={statusOf(configuration)} /> },
      { label: 'Evaluation ID', value: configuration.id },
      { label: 'IAM role', value: <RoleLink roleArn={configuration.roleArn} showsArn /> },
      { label: 'Service names', value: formatList(configuration.serviceNames) },
    ],
    [
      { label: 'Description', value: formatOptional(configuration.description) },
      {
        label: 'Output data source',
        value: outputLogGroupName ? <LogGroupLink name={outputLogGroupName} /> : EMPTY_VALUE,
      },
      logGroupNamePrefixes.length > 0
        ? { label: 'CloudWatch log group prefixes', value: formatList(logGroupNamePrefixes) }
        : {
            label: 'CloudWatch log groups',
            value: logGroupNames.map((name) => (
              <div key={name}>
                <LogGroupLink name={name} />
              </div>
            )),
          },
    ],
    [
      {
        label: 'Session timeout',
        value:
          sessionTimeoutMinutes === null
            ? DEFAULT_SESSION_TIMEOUT
            : `${sessionTimeoutMinutes} minutes`,
      },
      {
        label: 'Sampling percentage',
        value: samplingPercentage === null ? EMPTY_VALUE : `${samplingPercentage}%`,
      },
      { label: 'ARN', value: <CopyableValue label="ARN" value={configuration.arn} /> },
      { label: 'Creation date', value: formatDateTime(configuration.createdAt) },
      { label: 'Last updated date', value: formatDateTime(configuration.updatedAt) },
    ],
  ];
  return (
    <Container header={<Header variant="h2">General Information</Header>}>
      <SpaceBetween size="l">
        <ColumnLayout columns={3}>
          {columns.map((items, index) => (
            <KeyValuePairs key={index} columns={1} items={items} />
          ))}
        </ColumnLayout>
        {otherSettings.length > 0 && (
          <Box color="text-body-secondary">
            Other settings: {formatOtherSettings(otherSettings)}
          </Box>
        )}
      </SpaceBetween>
    </Container>
  );
}

interface UsedEvaluator {
  id: string;
  name: string;
  description: string | undefined;
  type: string;
  hasPage: boolean;
}

/** The list of the service lacks a deleted evaluator, and it can fail to load. */
function usedEvaluator(id: string, evaluators: EvaluatorSummary[] | undefined): UsedEvaluator {
  const evaluator = evaluators?.find((item) => item.id === id);
  if (!evaluator) {
    const isDeleted = isDeletedEvaluator(id, evaluators);
    return {
      id,
      name: isDeleted ? `${id} (deleted)` : formatEvaluatorName(id),
      description: undefined,
      type: EMPTY_VALUE,
      hasPage: !isDeleted && !isProvidedEvaluator(id),
    };
  }
  const isProvided = isBuiltIn(evaluator);
  return {
    id,
    name: formatEvaluatorName(evaluator.name),
    description: isProvided ? builtInDescription(evaluator) : (evaluator.description ?? undefined),
    type: formatEvaluatorType(evaluator.type),
    hasPage: !isProvided,
  };
}

const EVALUATOR_COLUMNS: TableProps.ColumnDefinition<UsedEvaluator>[] = [
  {
    id: 'name',
    header: 'Name',
    cell: ({ id, name, hasPage }) =>
      hasPage ? <RouterLink href={evaluationPaths.evaluator(id)}>{name}</RouterLink> : name,
    sortingField: 'name',
    isRowHeader: true,
  },
  {
    id: 'description',
    header: 'Description',
    cell: ({ description }) => description ?? EMPTY_VALUE,
    sortingField: 'description',
  },
  { id: 'type', header: 'Type', cell: ({ type }) => type, sortingField: 'type' },
];

function EvaluatorsTable({ ids }: { ids: readonly string[] }) {
  const { data, isPending, isFetching, refetch } = useEvaluators();
  return (
    <ResourceTable
      title="Evaluators"
      variant="container"
      hidesRefresh
      query={{
        // Without the list, the table still names the evaluators
        data: isPending ? undefined : ids.map((id) => usedEvaluator(id, data)),
        error: null,
        isPending,
        isFetching,
        refetch,
      }}
      columnDefinitions={EVALUATOR_COLUMNS}
      getKey={({ id }) => id}
      getName={({ name }) => name}
      getSearchTexts={({ name, description, type }) => [name, description ?? '', type]}
      emptyTitle="No evaluators"
      emptyDescription=""
    />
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
    />
  );
}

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
        <GeneralInformation configuration={configuration} />
        <EvaluatorsTable ids={configuration.evaluatorIds} />
        {configuration.filters.length > 0 && <FiltersTable filters={configuration.filters} />}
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
              isOnDetailsPage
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
