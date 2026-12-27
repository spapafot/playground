import Container from '@cloudscape-design/components/container';
import ContentLayout from '@cloudscape-design/components/content-layout';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table from '@cloudscape-design/components/table';
import { useParams } from 'react-router-dom';

import { isNotFound } from '../../../api/client';
import { CopyableValue } from '../../../components/CopyableValue';
import { LoadingState } from '../../../components/LoadingState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { RouterLink } from '../../../components/RouterLink';
import { EMPTY_VALUE } from '../../../config';
import { formatDateTime } from '../../../utils/format';
import { evaluationPaths } from '../evaluations/evaluations-paths';
import { StatusCell } from '../identity-memory/components/StatusCell';
import { formatOptional } from '../identity-memory/identity-memory-format';
import { toolsPaths } from '../tools/tools-paths';
import { useTargets } from '../tools/tools-queries';
import { describeCandidate } from './ab-test-form';
import { AbTestActions } from './AbTestActions';
import { AbTestNotFound } from './AbTestNotFound';
import {
  AB_TEST_LIMITATION,
  abTestStatus,
  executionStatusDisplay,
  idOfArn,
} from './optimizations-format';
import { useAbTest } from './optimizations-queries';
import type { AbTest, AbTestCandidate } from './optimizations-types';

const ALL_TRAFFIC = 100;

function Details({ test }: { test: AbTest }) {
  return (
    <Container header={<Header variant="h2">A/B test details</Header>}>
      <KeyValuePairs
        columns={3}
        items={[
          { label: 'A/B test ID', value: test.id },
          { label: 'ARN', value: <CopyableValue label="ARN" value={test.arn} /> },
          { label: 'Description', value: formatOptional(test.description) },
          { label: 'Status', value: <StatusCell status={abTestStatus(test.status)} /> },
          {
            label: 'Execution status',
            value: <StatusCell status={executionStatusDisplay(test.executionStatus)} />,
          },
          { label: 'Service role ARN', value: formatOptional(test.roleArn) },
          {
            label: 'Gateway',
            value: (
              <RouterLink href={toolsPaths.gateway(test.gatewayId)}>{test.gatewayId}</RouterLink>
            ),
          },
          { label: 'Target path', value: test.targetPath ?? 'Every path' },
          { label: 'Created', value: formatDateTime(test.createdAt) },
          { label: 'Last updated', value: formatDateTime(test.updatedAt) },
          { label: 'Start time', value: formatDateTime(test.startedAt) },
          { label: 'Stop time', value: formatDateTime(test.stoppedAt) },
        ]}
      />
    </Container>
  );
}

/** The page of a target needs its ID, but the A/B test keeps the name. */
function TargetName({ gatewayId, name }: { gatewayId: string; name: string }) {
  const { data: targets } = useTargets(gatewayId);
  const target = targets?.find((candidate) => candidate.name === name);
  if (target) return <RouterLink href={toolsPaths.target(gatewayId, target.id)}>{name}</RouterLink>;
  return targets ? `${name} (deleted)` : name;
}

function Candidate({
  gatewayId,
  candidate,
}: {
  gatewayId: string;
  candidate: AbTestCandidate | null;
}) {
  if (!candidate) return EMPTY_VALUE;
  if (candidate.type === 'TARGET') {
    return <TargetName gatewayId={gatewayId} name={candidate.targetName} />;
  }
  const { bundleArn, versionId } = candidate;
  return (
    <RouterLink href={toolsPaths.bundleVersion(idOfArn(bundleArn), versionId)}>
      {describeCandidate(candidate)}
    </RouterLink>
  );
}

const CANDIDATE_TYPES: Record<AbTestCandidate['type'], string> = {
  TARGET: 'Gateway target',
  BUNDLE: 'Configuration bundle',
};

function VariantsTable({ test }: { test: AbTest }) {
  const { gatewayId, evaluation } = test;
  const { control, treatment, treatmentPercentage } = test.variants;
  return (
    <Table
      items={[
        {
          name: 'Control',
          candidate: control,
          percentage: ALL_TRAFFIC - treatmentPercentage,
          evaluationArn: evaluation.sharedArn ?? evaluation.controlArn,
        },
        {
          name: 'Treatment',
          candidate: treatment,
          percentage: treatmentPercentage,
          evaluationArn: evaluation.sharedArn ?? evaluation.treatmentArn,
        },
      ]}
      wrapLines
      ariaLabels={{ tableLabel: 'Variants' }}
      header={<Header variant="h2">Variants</Header>}
      columnDefinitions={[
        { id: 'name', header: 'Variant', cell: ({ name }) => name, isRowHeader: true },
        {
          id: 'type',
          header: 'Type',
          cell: ({ candidate }) => (candidate ? CANDIDATE_TYPES[candidate.type] : EMPTY_VALUE),
        },
        {
          id: 'candidate',
          header: 'Candidate',
          cell: ({ candidate }) => <Candidate gatewayId={gatewayId} candidate={candidate} />,
        },
        { id: 'traffic', header: 'Traffic', cell: ({ percentage }) => `${percentage}%` },
        {
          id: 'evaluation',
          header: 'Evaluation configuration',
          cell: ({ evaluationArn }) =>
            evaluationArn ? (
              <RouterLink href={evaluationPaths.configuration(idOfArn(evaluationArn))}>
                {idOfArn(evaluationArn)}
              </RouterLink>
            ) : (
              EMPTY_VALUE
            ),
        },
      ]}
    />
  );
}

/** Built without a capture. The results of the variants are left out: the emulator has none. */
export function AbTestDetailsPage() {
  const { abTestId = '' } = useParams();
  const { data: test, error, refetch } = useAbTest(abTestId);

  if (isNotFound(error)) return <AbTestNotFound id={abTestId} />;

  function renderContent() {
    if (error) {
      return (
        <ResourceErrorAlert error={error} resourceLabel="A/B test" onRetry={() => void refetch()} />
      );
    }
    if (!test) return <LoadingState text="Loading A/B test" />;
    return (
      <SpaceBetween size="l">
        <Details test={test} />
        <VariantsTable test={test} />
      </SpaceBetween>
    );
  }

  return (
    <ContentLayout
      header={
        <Header
          variant="h1"
          description={AB_TEST_LIMITATION}
          actions={test && <AbTestActions test={test} />}
        >
          {test?.name ?? abTestId}
        </Header>
      }
    >
      {renderContent()}
    </ContentLayout>
  );
}
