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
import { ResourceTags } from '../components/ResourceTags';
import { StatusCell } from '../components/StatusCell';
import { DeleteFlowModal } from './DeleteFlowModals';
import { EditFlowModal } from './EditFlowModal';
import { flowStatusDisplay } from './flow-format';
import { flowPaths } from './flow-paths';
import { useFlow, useFlowTags, useSetFlowTags } from './flow-queries';
import type { Flow } from './flow-types';
import { FlowAliasesTable } from './FlowAliasesTable';
import { FlowDefinitionContent } from './FlowDefinitionContent';
import { FlowValidationAlert } from './FlowValidationAlert';
import { FlowVersionsTable } from './FlowVersionsTable';

function FlowOverview({ flow }: { flow: Flow }) {
  const [isEditing, setIsEditing] = useState(false);
  return (
    <Container
      header={
        <Header
          variant="h2"
          actions={
            <Button ariaLabel="Edit flow details" onClick={() => setIsEditing(true)}>
              Edit
            </Button>
          }
        >
          Flow details
        </Header>
      }
    >
      <KeyValuePairs
        columns={3}
        items={[
          { label: 'Name', value: flow.name },
          { label: 'ID', value: <CopyableValue label="ID" value={flow.id} /> },
          { label: 'ARN', value: <CopyableValue label="ARN" value={flow.arn} /> },
          { label: 'Description', value: flow.description ?? EMPTY_VALUE },
          { label: 'Status', value: <StatusCell status={flowStatusDisplay(flow.status)} /> },
          {
            label: 'Service role',
            value: <CopyableValue label="Service role" value={flow.roleArn} />,
          },
          { label: 'KMS key', value: flow.kmsKeyArn ?? 'AWS managed key' },
          { label: 'Creation time', value: formatDateTime(flow.createdAt) },
          { label: 'Last updated', value: formatDateTime(flow.updatedAt) },
        ]}
      />
      {isEditing && <EditFlowModal flow={flow} onDismiss={() => setIsEditing(false)} />}
    </Container>
  );
}

function FlowTags({ flowId }: { flowId: string }) {
  return (
    <ResourceTags
      query={useFlowTags(flowId)}
      mutation={useSetFlowTags(flowId)}
      resourceLabel="flow"
    />
  );
}

/** Flow details, built without a capture from the sections in the AWS documentation. */
export function FlowDetailsPage() {
  const { flowId = '' } = useParams();
  const navigate = useNavigate();
  const { data: flow, error, isPending, refetch } = useFlow(flowId);
  const [deletingFlow, setDeletingFlow] = useState<Flow | null>(null);

  if (isMissingResource(error)) {
    return (
      <NotFoundState
        title="Flow not found"
        message={`No flow has the ID ${flowId}.`}
        backHref={flowPaths.list}
        backText="View flows"
      />
    );
  }

  function renderContent() {
    if (error && !flow) {
      return (
        <ResourceErrorAlert error={error} resourceLabel="flow" onRetry={() => void refetch()} />
      );
    }
    if (isPending || !flow) return <LoadingState text="Loading flow" />;
    return (
      <SpaceBetween size="l">
        <FlowOverview flow={flow} />
        <Container
          header={
            <Header
              variant="h2"
              actions={
                <Button onClick={() => navigate(flowPaths.builder(flow.id))}>
                  Edit in flow builder
                </Button>
              }
            >
              Working draft
            </Header>
          }
        >
          <SpaceBetween size="l">
            <FlowValidationAlert validations={flow.validations} />
            <FlowDefinitionContent definition={flow.definition} />
          </SpaceBetween>
        </Container>
        <FlowVersionsTable flow={flow} />
        <FlowAliasesTable flow={flow} />
        <FlowTags flowId={flow.id} />
      </SpaceBetween>
    );
  }

  return (
    <ContentLayout
      header={
        <Header
          variant="h1"
          actions={flow && <Button onClick={() => setDeletingFlow(flow)}>Delete</Button>}
        >
          {flow?.name ?? flowId}
        </Header>
      }
    >
      {renderContent()}
      {deletingFlow && (
        <DeleteFlowModal
          flow={deletingFlow}
          onDismiss={() => setDeletingFlow(null)}
          onDeleted={() => navigate(flowPaths.list)}
        />
      )}
    </ContentLayout>
  );
}
