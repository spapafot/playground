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
import { EmptyState } from '../../../components/EmptyState';
import { LoadingState } from '../../../components/LoadingState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { EMPTY_VALUE } from '../../../config';
import { formatDateTime } from '../../../utils/format';
import { formatDurationWithUnit } from '../../../utils/duration';
import { agentCorePaths } from '../agentcore-paths';
import { formatList } from '../components/value-lists';
import { RuntimeStatus } from '../runtime/components/RuntimeStatus';
import { isTransitional } from '../runtime/runtime-format';
import { DeleteHarnessModal } from './DeleteHarnessModal';
import {
  formatMemory,
  formatModel,
  formatToolResource,
  formatToolType,
  formatTruncation,
} from './harness-format';
import { harnessPaths } from './harness-paths';
import { useHarness } from './harness-queries';
import type { Harness, HarnessTool } from './harness-types';
import { HarnessNotFound } from './HarnessNotFound';
import './harness-chat.css';

function copyable(label: string, value: string | null) {
  return value ? <CopyableValue label={label} value={value} /> : EMPTY_VALUE;
}

function HarnessDetails({ harness }: { harness: Harness }) {
  return (
    <Container header={<Header variant="h2">Harness details</Header>}>
      <KeyValuePairs
        columns={3}
        items={[
          { label: 'Name', value: harness.name },
          { label: 'Harness ID', value: harness.id },
          { label: 'Harness ARN', value: copyable('Harness ARN', harness.arn) },
          { label: 'Status', value: <RuntimeStatus status={harness.status} /> },
          { label: 'Version', value: harness.version ?? EMPTY_VALUE },
          { label: 'Service role', value: copyable('Service role', harness.roleArn) },
          { label: 'Created', value: formatDateTime(harness.createdAt) },
          { label: 'Last updated', value: formatDateTime(harness.updatedAt) },
          ...(harness.failureReason
            ? [{ label: 'Failure reason', value: harness.failureReason }]
            : []),
        ]}
      />
    </Container>
  );
}

function AgentLoop({ harness }: { harness: Harness }) {
  const { maxTokens, maxIterations, timeoutSeconds } = harness;
  return (
    <Container header={<Header variant="h2">Agent loop</Header>}>
      <SpaceBetween size="l">
        <KeyValuePairs
          columns={3}
          items={[
            { label: 'Model', value: formatModel(harness.model) },
            { label: 'Memory', value: formatMemory(harness.memory) },
            { label: 'Allowed tools', value: formatList(harness.allowedTools) },
            { label: 'Maximum iterations', value: maxIterations ?? EMPTY_VALUE },
            { label: 'Maximum tokens', value: maxTokens ?? EMPTY_VALUE },
            {
              label: 'Timeout',
              value: timeoutSeconds
                ? formatDurationWithUnit(timeoutSeconds).toLowerCase()
                : EMPTY_VALUE,
            },
            { label: 'Truncation', value: formatTruncation(harness.truncationStrategy) },
          ]}
        />
        <KeyValuePairs
          columns={1}
          items={[
            {
              label: 'System prompt',
              value: (
                <div className="agentcore-chat-text">{harness.systemPrompt || EMPTY_VALUE}</div>
              ),
            },
          ]}
        />
      </SpaceBetween>
    </Container>
  );
}

function ToolsTable({ tools }: { tools: HarnessTool[] }) {
  return (
    <Table
      items={tools}
      variant="container"
      ariaLabels={{ tableLabel: 'Tools' }}
      header={<Header counter={`(${tools.length})`}>Tools</Header>}
      empty={<EmptyState title="No tools" description="This harness has no tools." />}
      columnDefinitions={[
        {
          id: 'name',
          header: 'Name',
          cell: (tool) => tool.name ?? EMPTY_VALUE,
          isRowHeader: true,
        },
        { id: 'type', header: 'Type', cell: (tool) => formatToolType(tool.type) },
        { id: 'resource', header: 'Resource', cell: formatToolResource },
      ]}
    />
  );
}

/** Built without a capture. */
export function HarnessDetailsPage() {
  const { harnessId = '' } = useParams();
  const navigate = useNavigate();
  const { data: harness, error, refetch } = useHarness(harnessId);
  const [isDeleting, setIsDeleting] = useState(false);
  const isChanging = isTransitional(harness?.status ?? null);

  if (isNotFound(error)) return <HarnessNotFound id={harnessId} />;

  return (
    <ContentLayout
      header={
        <Header
          variant="h1"
          actions={
            harness && (
              <SpaceBetween direction="horizontal" size="xs">
                <Button disabled={isChanging} onClick={() => setIsDeleting(true)}>
                  Delete
                </Button>
                <Button
                  disabled={isChanging}
                  onClick={() => navigate(harnessPaths.editHarness(harness.id))}
                >
                  Edit
                </Button>
                <Button
                  variant="primary"
                  disabled={isChanging}
                  onClick={() => navigate(harnessPaths.testHarness(harness.id))}
                >
                  Test Harness
                </Button>
              </SpaceBetween>
            )
          }
        >
          {harness?.name ?? harnessId}
        </Header>
      }
    >
      {harness ? (
        <SpaceBetween size="l">
          <HarnessDetails harness={harness} />
          <AgentLoop harness={harness} />
          <ToolsTable tools={harness.tools} />
        </SpaceBetween>
      ) : error ? (
        <ResourceErrorAlert error={error} resourceLabel="harness" onRetry={() => void refetch()} />
      ) : (
        <LoadingState text="Loading harness" />
      )}
      {isDeleting && harness && (
        <DeleteHarnessModal
          harness={harness}
          onDismiss={() => setIsDeleting(false)}
          onDeleted={() => navigate(agentCorePaths.agents)}
        />
      )}
    </ContentLayout>
  );
}
