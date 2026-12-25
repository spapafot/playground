import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import ContentLayout from '@cloudscape-design/components/content-layout';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { CopyableValue } from '../../../components/CopyableValue';
import { LoadingState } from '../../../components/LoadingState';
import { NotFoundState } from '../../../components/NotFoundState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { EMPTY_VALUE } from '../../../config';
import { formatDateTime } from '../../../utils/format';
import { isMissingResource } from '../bedrock-errors';
import { StatusCell } from '../components/StatusCell';
import { DeleteFlowVersionModal } from './DeleteFlowModals';
import { flowStatusDisplay } from './flow-format';
import { flowPaths } from './flow-paths';
import { useFlowVersion } from './flow-queries';
import type { FlowVersion } from './flow-types';
import { FlowDefinitionContent } from './FlowDefinitionContent';

/** Version details, built without a capture from the sections in the AWS documentation. */
export function FlowVersionPage() {
  const { flowId = '', version = '' } = useParams();
  const navigate = useNavigate();
  const { data: flow, error, isPending, refetch } = useFlowVersion(flowId, version);
  const [deletingVersion, setDeletingVersion] = useState<FlowVersion | null>(null);

  if (isMissingResource(error)) {
    return (
      <NotFoundState
        title="Version not found"
        message={`The flow ${flowId} has no version ${version}.`}
        backHref={flowPaths.flow(flowId)}
        backText="View flow"
      />
    );
  }

  function renderContent() {
    if (error) {
      return (
        <ResourceErrorAlert error={error} resourceLabel="version" onRetry={() => void refetch()} />
      );
    }
    if (isPending || !flow) return <LoadingState text="Loading version" />;
    return (
      <SpaceBetween size="l">
        <Container header={<Header variant="h2">Version details</Header>}>
          <KeyValuePairs
            columns={3}
            items={[
              { label: 'Flow', value: flow.name },
              { label: 'ARN', value: <CopyableValue label="ARN" value={flow.arn} /> },
              { label: 'Description', value: flow.description ?? EMPTY_VALUE },
              { label: 'Status', value: <StatusCell status={flowStatusDisplay(flow.status)} /> },
              {
                label: 'Service role',
                value: <CopyableValue label="Service role" value={flow.roleArn} />,
              },
              { label: 'Creation time', value: formatDateTime(flow.createdAt) },
            ]}
          />
        </Container>
        <Container header={<Header variant="h2">Flow definition</Header>}>
          <FlowDefinitionContent definition={flow.definition} />
        </Container>
      </SpaceBetween>
    );
  }

  return (
    <ContentLayout
      header={
        <Header
          variant="h1"
          actions={flow && <Button onClick={() => setDeletingVersion(flow)}>Delete</Button>}
        >
          {`Version ${version}`}
        </Header>
      }
    >
      {renderContent()}
      {deletingVersion && (
        <DeleteFlowVersionModal
          flow={deletingVersion}
          version={version}
          onDismiss={() => setDeletingVersion(null)}
          onDeleted={() => navigate(flowPaths.flow(flowId))}
        />
      )}
    </ContentLayout>
  );
}
