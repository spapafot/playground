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

import { isNotFound } from '../../../api/client';
import { CopyableValue } from '../../../components/CopyableValue';
import { JsonBlock } from '../../../components/JsonBlock';
import { LoadingState } from '../../../components/LoadingState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { EMPTY_VALUE } from '../../../config';
import { formatDateTime } from '../../../utils/format';
import { StatusCell } from '../identity-memory/components/StatusCell';
import { formatOptional } from '../identity-memory/identity-memory-format';
import { DeleteEvaluatorModal } from './DeleteEvaluatorModal';
import {
  evaluationStatus,
  formatEvaluatorType,
  formatLevel,
  formatOtherSettings,
} from './evaluations-format';
import { evaluationPaths } from './evaluations-paths';
import { useEvaluator } from './evaluations-queries';
import type {
  Evaluator,
  EvaluatorLambda,
  Judge,
  RatingLevel,
  RatingScale,
} from './evaluations-types';
import { deleteDisabledReason, editDisabledReason } from './evaluator-actions';
import { EvaluatorNotFound } from './EvaluatorNotFound';
import { EVALUATOR_LIMITATION } from './limitations';

function formatNumber(value: number | null): string {
  return value === null ? EMPTY_VALUE : String(value);
}

function Details({ evaluator }: { evaluator: Evaluator }) {
  return (
    <Container header={<Header variant="h2">Custom evaluator details</Header>}>
      <KeyValuePairs
        columns={3}
        items={[
          { label: 'Evaluator ID', value: evaluator.id },
          { label: 'ARN', value: <CopyableValue label="ARN" value={evaluator.arn} /> },
          { label: 'Status', value: <StatusCell status={evaluationStatus(evaluator.status)} /> },
          { label: 'Type', value: formatEvaluatorType(evaluator.type) },
          { label: 'Evaluation level', value: formatLevel(evaluator.level) },
          { label: 'Description', value: formatOptional(evaluator.description) },
          { label: 'Creation time', value: formatDateTime(evaluator.createdAt) },
          { label: 'Last updated', value: formatDateTime(evaluator.updatedAt) },
          {
            label: 'In use',
            value: evaluator.isLocked ? 'By an enabled evaluation configuration' : 'No',
          },
        ]}
      />
    </Container>
  );
}

function RatingScaleTable({ scale }: { scale: RatingScale }) {
  const isNumerical = scale.type === 'NUMERICAL';
  return (
    <Table
      items={scale.levels}
      ariaLabels={{ tableLabel: 'Scale definitions' }}
      header={
        <Header
          variant="h2"
          counter={`(${scale.levels.length})`}
          description={isNumerical ? 'A scale of numeric values.' : 'A scale of string values.'}
        >
          Scale definitions
        </Header>
      }
      columnDefinitions={[
        ...(isNumerical
          ? [
              {
                id: 'value',
                header: 'Value',
                cell: ({ value }: RatingLevel) => formatNumber(value ?? null),
              },
            ]
          : []),
        { id: 'label', header: 'Label', cell: ({ label }) => label, isRowHeader: true },
        {
          id: 'definition',
          header: 'Definition',
          cell: ({ definition }) => definition || EMPTY_VALUE,
        },
      ]}
      empty="No levels"
    />
  );
}

function JudgeDetails({ judge }: { judge: Judge }) {
  return (
    <SpaceBetween size="l">
      <Container header={<Header variant="h2">Custom evaluator definition</Header>}>
        <SpaceBetween size="l">
          <KeyValuePairs
            columns={4}
            items={[
              { label: 'Model', value: formatOptional(judge.modelId) },
              { label: 'Max. output tokens', value: formatNumber(judge.maxTokens) },
              { label: 'Temperature', value: formatNumber(judge.temperature) },
              { label: 'Top P', value: formatNumber(judge.topP) },
            ]}
          />
          {judge.otherSettings.length > 0 && (
            <Box color="text-body-secondary">
              Other settings: {formatOtherSettings(judge.otherSettings)}
            </Box>
          )}
          <div>
            <Box variant="awsui-key-label">Instruction</Box>
            <JsonBlock text={judge.instructions} label="Instruction" showCopyButton />
          </div>
        </SpaceBetween>
      </Container>
      {judge.ratingScale && <RatingScaleTable scale={judge.ratingScale} />}
    </SpaceBetween>
  );
}

function LambdaDetails({ lambda }: { lambda: EvaluatorLambda }) {
  return (
    <Container header={<Header variant="h2">Custom evaluator definition</Header>}>
      <KeyValuePairs
        columns={3}
        items={[
          {
            label: 'Lambda ARN',
            value: <CopyableValue label="Lambda ARN" value={lambda.functionArn} />,
          },
          {
            label: 'Lambda runtime timeout',
            value:
              lambda.timeoutSeconds === null ? EMPTY_VALUE : `${lambda.timeoutSeconds} seconds`,
          },
        ]}
      />
    </Container>
  );
}

/** Built without a capture. */
export function EvaluatorDetailsPage() {
  const { evaluatorId = '' } = useParams();
  const navigate = useNavigate();
  const { data: evaluator, error, refetch } = useEvaluator(evaluatorId);
  const [isDeleting, setIsDeleting] = useState(false);

  if (isNotFound(error)) return <EvaluatorNotFound id={evaluatorId} />;

  function renderContent() {
    if (error) {
      return (
        <ResourceErrorAlert
          error={error}
          resourceLabel="evaluator"
          onRetry={() => void refetch()}
        />
      );
    }
    if (!evaluator) return <LoadingState text="Loading evaluator" />;
    return (
      <SpaceBetween size="l">
        <Details evaluator={evaluator} />
        {evaluator.judge && <JudgeDetails judge={evaluator.judge} />}
        {evaluator.lambda && <LambdaDetails lambda={evaluator.lambda} />}
      </SpaceBetween>
    );
  }

  return (
    <ContentLayout
      header={
        <Header
          variant="h1"
          description={EVALUATOR_LIMITATION}
          actions={
            <SpaceBetween direction="horizontal" size="xs">
              <Button
                disabled={!evaluator || deleteDisabledReason(evaluator) !== undefined}
                disabledReason={evaluator && deleteDisabledReason(evaluator)}
                onClick={() => setIsDeleting(true)}
              >
                Delete
              </Button>
              <Button
                disabled={!evaluator || editDisabledReason(evaluator) !== undefined}
                disabledReason={evaluator && editDisabledReason(evaluator)}
                onClick={() => navigate(evaluationPaths.editEvaluator(evaluatorId))}
              >
                Edit
              </Button>
            </SpaceBetween>
          }
        >
          {evaluator?.name ?? evaluatorId}
        </Header>
      }
    >
      {renderContent()}
      {isDeleting && evaluator && (
        <DeleteEvaluatorModal
          evaluator={evaluator}
          onDismiss={() => setIsDeleting(false)}
          onDeleted={() => navigate(evaluationPaths.tab('evaluators'))}
        />
      )}
    </ContentLayout>
  );
}
