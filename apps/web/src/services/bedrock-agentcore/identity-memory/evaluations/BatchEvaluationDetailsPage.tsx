import Alert from '@cloudscape-design/components/alert';
import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import ContentLayout from '@cloudscape-design/components/content-layout';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table from '@cloudscape-design/components/table';
import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { isNotFound } from '../../../../api/client';
import { CopyableValue } from '../../../../components/CopyableValue';
import { LoadingState } from '../../../../components/LoadingState';
import { ResourceErrorAlert } from '../../../../components/ResourceErrorAlert';
import { useNotifications, useReportError } from '../../../../shell/notifications';
import { formatDateTime } from '../../../../utils/format';
import { BATCH_EVALUATION_LIMITATION } from '../../evaluations/limitations';
import { DeleteResourcesModal } from '../components/DeleteResourcesModal';
import { ResourceNotFound } from '../components/ResourceNotFound';
import { StatusCell } from '../components/StatusCell';
import {
  batchEvaluationStatus,
  formatList,
  formatOptional,
  isEvaluationRunning,
  isEvaluationStoppable,
} from '../identity-memory-format';
import { identityMemoryPaths } from '../identity-memory-paths';
import {
  useBatchEvaluation,
  useDeleteBatchEvaluations,
  useStopBatchEvaluation,
} from '../identity-memory-queries';
import type { BatchEvaluation, BatchEvaluationResults } from '../identity-memory-types';

function Results({ results }: { results: BatchEvaluationResults }) {
  return (
    <SpaceBetween size="l">
      <Container header={<Header variant="h2">Results</Header>}>
        <KeyValuePairs
          columns={4}
          items={[
            { label: 'Sessions completed', value: formatOptional(results.sessionsCompleted) },
            { label: 'Sessions in progress', value: formatOptional(results.sessionsInProgress) },
            { label: 'Sessions failed', value: formatOptional(results.sessionsFailed) },
            { label: 'Sessions ignored', value: formatOptional(results.sessionsIgnored) },
            { label: 'Total sessions', value: formatOptional(results.totalSessions) },
          ]}
        />
      </Container>
      <Table
        variant="container"
        items={results.evaluators}
        trackBy="evaluatorId"
        header={<Header variant="h2">Evaluator scores</Header>}
        columnDefinitions={[
          { id: 'evaluator', header: 'Evaluator', cell: (item) => item.evaluatorId },
          {
            id: 'averageScore',
            header: 'Average score',
            cell: (item) => formatOptional(item.averageScore),
          },
          {
            id: 'totalEvaluated',
            header: 'Evaluated',
            cell: (item) => formatOptional(item.totalEvaluated),
          },
          { id: 'totalFailed', header: 'Failed', cell: (item) => formatOptional(item.totalFailed) },
        ]}
        empty="No scores"
      />
    </SpaceBetween>
  );
}

function EvaluationContent({ evaluation }: { evaluation: BatchEvaluation }) {
  const dataSource = evaluation.dataSource;
  return (
    <SpaceBetween size="l">
      {evaluation.errorDetails.length > 0 && (
        <Alert type="error" header="Errors">
          {evaluation.errorDetails.map((detail) => (
            <div key={detail}>{detail}</div>
          ))}
        </Alert>
      )}
      <Container header={<Header variant="h2">Batch evaluation details</Header>}>
        <KeyValuePairs
          columns={3}
          items={[
            { label: 'Name', value: evaluation.name },
            {
              label: 'Batch evaluation ID',
              value: <CopyableValue label="Batch evaluation ID" value={evaluation.id} />,
            },
            { label: 'ARN', value: <CopyableValue label="ARN" value={evaluation.arn} /> },
            {
              label: 'Status',
              value: <StatusCell status={batchEvaluationStatus(evaluation.status)} />,
            },
            { label: 'Description', value: formatOptional(evaluation.description) },
            { label: 'Creation time', value: formatDateTime(evaluation.createdAt) },
            { label: 'Updated time', value: formatDateTime(evaluation.updatedAt) },
          ]}
        />
      </Container>
      <Container
        header={
          <Header variant="h2" counter={`(${evaluation.evaluatorIds.length})`}>
            Evaluators
          </Header>
        }
      >
        {evaluation.evaluatorIds.length > 0 ? (
          <SpaceBetween size="xxs">
            {evaluation.evaluatorIds.map((id) => (
              <Box key={id}>{id}</Box>
            ))}
          </SpaceBetween>
        ) : (
          <Box color="text-body-secondary">No evaluators.</Box>
        )}
      </Container>
      <Container header={<Header variant="h2">Data source</Header>}>
        <KeyValuePairs
          columns={2}
          items={[
            { label: 'Type', value: 'CloudWatch Logs' },
            { label: 'Service names', value: formatList(dataSource?.serviceNames ?? []) },
            { label: 'Log group names', value: formatList(dataSource?.logGroupNames ?? []) },
            {
              label: 'Log group name prefixes',
              value: formatList(dataSource?.logGroupNamePrefixes ?? []),
            },
            { label: 'Session IDs', value: formatList(dataSource?.sessionIds ?? []) },
          ]}
        />
      </Container>
      {evaluation.results && <Results results={evaluation.results} />}
    </SpaceBetween>
  );
}

/** Built without a capture. The page refreshes itself until the evaluation finishes. */
export function BatchEvaluationDetailsPage() {
  const { evaluationId = '' } = useParams();
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const { data: evaluation, error, isPending, refetch } = useBatchEvaluation(evaluationId);
  const stopEvaluation = useStopBatchEvaluation();
  const deleteEvaluations = useDeleteBatchEvaluations();
  const [isDeleting, setIsDeleting] = useState(false);
  const name = evaluation?.name ?? evaluationId;

  if (isNotFound(error)) {
    return (
      <ResourceNotFound
        resourceLabel="Batch evaluation"
        id={evaluationId}
        backHref={identityMemoryPaths.evaluations}
        backText="Go to Evaluations"
      />
    );
  }

  function stop(): void {
    stopEvaluation.mutate(evaluationId, {
      onSuccess: () => notify({ type: 'success', content: `Stopping batch evaluation ${name}.` }),
      onError: (stopError) => reportError(stopError, `Failed to stop batch evaluation ${name}`),
    });
  }

  function renderContent() {
    if (error) {
      return (
        <ResourceErrorAlert
          error={error}
          resourceLabel="batch evaluation"
          onRetry={() => void refetch()}
        />
      );
    }
    if (isPending) return <LoadingState text="Loading batch evaluation" />;
    return <EvaluationContent evaluation={evaluation} />;
  }

  return (
    <ContentLayout
      header={
        <Header
          variant="h1"
          description={BATCH_EVALUATION_LIMITATION}
          actions={
            <SpaceBetween direction="horizontal" size="xs">
              {evaluation && isEvaluationStoppable(evaluation.status) && (
                <Button loading={stopEvaluation.isPending} onClick={stop}>
                  Stop
                </Button>
              )}
              <Button
                disabled={!evaluation || isEvaluationRunning(evaluation.status)}
                onClick={() => setIsDeleting(true)}
              >
                Delete
              </Button>
            </SpaceBetween>
          }
        >
          {name}
        </Header>
      }
    >
      {renderContent()}
      {isDeleting && evaluation && (
        <DeleteResourcesModal
          resources={[{ key: evaluation.id, name: evaluation.name }]}
          labels={['batch evaluation', 'batch evaluations']}
          title="Batch evaluation"
          isDeleting={deleteEvaluations.isPending}
          deleteResources={(ids) => deleteEvaluations.mutateAsync(ids)}
          onDismiss={() => setIsDeleting(false)}
          onDeleted={() => navigate(identityMemoryPaths.evaluations)}
        />
      )}
    </ContentLayout>
  );
}
