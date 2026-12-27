import Alert from '@cloudscape-design/components/alert';
import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import ContentLayout from '@cloudscape-design/components/content-layout';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import SpaceBetween from '@cloudscape-design/components/space-between';
import StatusIndicator from '@cloudscape-design/components/status-indicator';
import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { CopyableValue } from '../../../../components/CopyableValue';
import { DeleteResourceModal } from '../../../../components/DeleteResourceModal';
import { LoadingState } from '../../../../components/LoadingState';
import { NotFoundState } from '../../../../components/NotFoundState';
import { ResourceErrorAlert } from '../../../../components/ResourceErrorAlert';
import { EMPTY_VALUE } from '../../../../config';
import { formatDateTime } from '../../../../utils/format';
import { isMissingResource } from '../../bedrock-errors';
import { buildStatus, buildTypeLabel, isBuildRunning } from '../safeguards-format';
import { safeguardsPaths } from '../safeguards-paths';
import { useBuildWorkflow, useDeleteBuildWorkflow } from '../safeguards-queries';
import type { BuildWorkflow } from '../safeguards-types';
import { BuildResultsSections } from './BuildResultsSections';

function BuildDetails({ build }: { build: BuildWorkflow }) {
  const status = buildStatus(build.status);
  return (
    <Container header={<Header variant="h2">Build details</Header>}>
      <KeyValuePairs
        columns={3}
        items={[
          {
            label: 'Build workflow ID',
            value: <CopyableValue label="Build workflow ID" value={build.id} />,
          },
          { label: 'Type', value: buildTypeLabel(build.type) },
          {
            label: 'Status',
            value: <StatusIndicator type={status.type}>{status.label}</StatusIndicator>,
          },
          { label: 'Document', value: build.documentName ?? EMPTY_VALUE },
          { label: 'Description', value: build.documentDescription ?? EMPTY_VALUE },
          { label: 'Created', value: formatDateTime(build.createdAt) },
          { label: 'Last updated', value: formatDateTime(build.updatedAt) },
        ]}
      />
    </Container>
  );
}

function BuildOutcome({ policyId, build }: { policyId: string; build: BuildWorkflow }) {
  if (isBuildRunning(build.status)) {
    return <Alert type="info">The results appear when the build completes.</Alert>;
  }
  if (build.status !== 'COMPLETED') return <Alert type="info">This build has no results.</Alert>;
  return (
    <SpaceBetween size="l">
      <Alert type="info">
        The emulator returns the definition that the build started with. It finds no conflicting
        rules, and it writes no build log, generated tests or fidelity report.
      </Alert>
      <BuildResultsSections policyId={policyId} workflowId={build.id} />
    </SpaceBetween>
  );
}

/** One build of a policy with its results, built without a capture. */
export function BuildResultsPage() {
  const { policyId = '', buildWorkflowId = '' } = useParams();
  const navigate = useNavigate();
  const { data: build, error, isPending, refetch } = useBuildWorkflow(policyId, buildWorkflowId);
  const deletion = useDeleteBuildWorkflow(policyId);
  const [deletingBuild, setDeletingBuild] = useState<BuildWorkflow>();
  const policyPath = safeguardsPaths.policy(policyId);

  if (isMissingResource(error)) {
    return (
      <NotFoundState
        title="Build not found"
        message={`The policy ${policyId} has no build with the ID ${buildWorkflowId}.`}
        backHref={policyPath}
        backText="View the policy"
      />
    );
  }

  function renderContent() {
    if (error) {
      return (
        <ResourceErrorAlert error={error} resourceLabel="build" onRetry={() => void refetch()} />
      );
    }
    if (isPending || !build) return <LoadingState text="Loading build" />;
    return (
      <SpaceBetween size="l">
        <BuildDetails build={build} />
        <BuildOutcome policyId={policyId} build={build} />
      </SpaceBetween>
    );
  }

  return (
    <ContentLayout
      header={
        <Header
          variant="h1"
          actions={
            build && (
              <Button
                disabled={isBuildRunning(build.status)}
                disabledReason="Wait until the build ends, or cancel it on the policy's page."
                onClick={() => setDeletingBuild(build)}
              >
                Delete
              </Button>
            )
          }
        >
          Build {buildWorkflowId}
        </Header>
      }
    >
      {renderContent()}
      {deletingBuild && (
        <DeleteResourceModal
          resourceType="build"
          name={deletingBuild.id}
          deletion={deletion}
          variables={deletingBuild}
          onDismiss={() => setDeletingBuild(undefined)}
          onDeleted={() => navigate(policyPath)}
        >
          Its results are lost. The policy keeps its working draft and its versions.
        </DeleteResourceModal>
      )}
    </ContentLayout>
  );
}
