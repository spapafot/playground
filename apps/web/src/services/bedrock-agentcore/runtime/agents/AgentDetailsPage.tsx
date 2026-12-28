import Alert from '@cloudscape-design/components/alert';
import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import ContentLayout from '@cloudscape-design/components/content-layout';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs, {
  type KeyValuePairsProps,
} from '@cloudscape-design/components/key-value-pairs';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table from '@cloudscape-design/components/table';
import { useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';

import { isNotFound } from '../../../../api/client';
import { CopyableValue } from '../../../../components/CopyableValue';
import { EmptyState } from '../../../../components/EmptyState';
import { LoadingState } from '../../../../components/LoadingState';
import { ResourceErrorAlert } from '../../../../components/ResourceErrorAlert';
import { RouterLink } from '../../../../components/RouterLink';
import { EMPTY_VALUE } from '../../../../config';
import { formatDateTime } from '../../../../utils/format';
import { capacityProviderId } from '../../capacity-providers/capacity-format';
import { capacityPaths } from '../../capacity-providers/capacity-paths';
import { formatAuthorizer, jwtAuthorizerItems } from '../../components/jwt-authorizer';
import { networkItems } from '../../components/network-values';
import { ResourceTags } from '../../components/ResourceTags';
import { AgentNotFound } from '../components/AgentNotFound';
import { RuntimeStatus } from '../components/RuntimeStatus';
import { VersionSelect } from '../components/VersionSelect';
import { formatCodeRuntime, formatSeconds, formatServerProtocol } from '../runtime-format';
import { runtimePaths, VERSION_SEARCH_PARAM } from '../runtime-paths';
import { useAgentRuntime } from '../runtime-queries';
import type { AgentRuntime, ServerProtocol } from '../runtime-types';
import { codeUri } from './agent-source';
import { DeleteAgentModal } from './DeleteAgentModal';
import { EndpointsTable } from './EndpointsTable';
import { FileSystemsTable } from './FileSystemsTable';
import { formatPorts, serverAddressValues } from './server-ports';

function copyable(label: string, value: string | null) {
  return value ? <CopyableValue label={label} value={value} /> : EMPTY_VALUE;
}

function AgentDetails({
  runtime,
  latestVersion,
  onVersionChange,
}: {
  runtime: AgentRuntime;
  latestVersion: string;
  onVersionChange: (version: string) => void;
}) {
  return (
    <Container
      header={
        <Header
          variant="h2"
          actions={
            <VersionSelect
              ariaLabel="Version"
              agentRuntimeId={runtime.id}
              value={runtime.version}
              latestVersion={latestVersion}
              onChange={onVersionChange}
            />
          }
        >
          Agent details
        </Header>
      }
    >
      <KeyValuePairs
        columns={3}
        items={[
          { label: 'Name', value: runtime.name },
          { label: 'Agent runtime ID', value: runtime.id },
          { label: 'Agent runtime ARN', value: copyable('Agent runtime ARN', runtime.arn) },
          { label: 'Status', value: <RuntimeStatus status={runtime.status} /> },
          { label: 'Version', value: runtime.version },
          { label: 'Description', value: runtime.description ?? EMPTY_VALUE },
          { label: 'Service role', value: copyable('Service role', runtime.roleArn) },
          {
            label: 'Workload identity ARN',
            value: copyable('Workload identity ARN', runtime.workloadIdentityArn),
          },
          { label: 'Created', value: formatDateTime(runtime.createdAt) },
          { label: 'Last updated', value: formatDateTime(runtime.updatedAt) },
          ...(runtime.failureReason
            ? [{ label: 'Failure reason', value: runtime.failureReason }]
            : []),
        ]}
      />
    </Container>
  );
}

function sourceItems({ code, containerUri }: AgentRuntime): KeyValuePairsProps.Item[] {
  if (!code) {
    return [{ label: 'Container image URI', value: copyable('Container image URI', containerUri) }];
  }
  return [
    { label: 'Code', value: copyable('S3 URI of the code', codeUri(code)) },
    ...(code.versionId ? [{ label: 'Object version', value: code.versionId }] : []),
    { label: 'Language runtime version', value: formatCodeRuntime(code.runtime) },
    { label: 'Agent entry point', value: code.entryPoint.join(' ') || EMPTY_VALUE },
  ];
}

function capacityProviderItem(arn: string): KeyValuePairsProps.Item {
  const id = capacityProviderId(arn);
  return {
    label: 'Capacity provider',
    value: <RouterLink href={capacityPaths.provider(id)}>{id}</RouterLink>,
  };
}

function RuntimeConfiguration({ runtime }: { runtime: AgentRuntime }) {
  const address = serverAddressValues(
    (runtime.serverProtocol ?? 'HTTP') as ServerProtocol,
    runtime.serverPort,
    runtime.serverPath,
  );
  return (
    <Container header={<Header variant="h2">Runtime configuration</Header>}>
      <KeyValuePairs
        columns={3}
        items={[
          ...sourceItems(runtime),
          ...networkItems(runtime),
          { label: 'Runtime platform version', value: runtime.platformVersion ?? EMPTY_VALUE },
          { label: 'Protocol', value: formatServerProtocol(runtime.serverProtocol) },
          { label: 'Port', value: address.serverPort },
          { label: 'Path', value: `/${address.serverPath}` },
          { label: 'Remote access', value: formatPorts(runtime.allowedPorts) || 'Disabled' },
          {
            label: 'Session idle timeout',
            value: formatSeconds(runtime.idleSessionTimeoutSeconds),
          },
          { label: 'Runtime lifecycle', value: formatSeconds(runtime.maxLifetimeSeconds) },
          ...(runtime.capacityProviderArn
            ? [capacityProviderItem(runtime.capacityProviderArn)]
            : []),
          {
            label: 'Inbound Auth',
            value: formatAuthorizer(runtime.jwt ? 'CUSTOM_JWT' : 'AWS_IAM'),
          },
          ...(runtime.jwt ? jwtAuthorizerItems(runtime.jwt) : []),
        ]}
      />
    </Container>
  );
}

function EnvironmentVariables({ runtime }: { runtime: AgentRuntime }) {
  const variables = Object.entries(runtime.environmentVariables).map(([key, value]) => ({
    key,
    value,
  }));
  return (
    <Table
      items={variables}
      trackBy="key"
      variant="container"
      wrapLines
      ariaLabels={{ tableLabel: 'Environment variables' }}
      header={<Header counter={`(${variables.length})`}>Environment variables</Header>}
      empty={
        <EmptyState
          title="No environment variables"
          description="This version has no environment variables."
        />
      }
      columnDefinitions={[
        { id: 'key', header: 'Key', cell: (variable) => variable.key, isRowHeader: true },
        { id: 'value', header: 'Value', cell: (variable) => variable.value || EMPTY_VALUE },
      ]}
    />
  );
}

/** Built without a capture. An older version is read once it is chosen. */
export function AgentDetailsPage() {
  const { agentRuntimeId = '' } = useParams();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const latest = useAgentRuntime(agentRuntimeId);
  const latestVersion = latest.data?.version ?? '';
  const requestedVersion = searchParams.get(VERSION_SEARCH_PARAM) ?? undefined;
  const olderVersion =
    requestedVersion && latestVersion && requestedVersion !== latestVersion
      ? requestedVersion
      : undefined;
  const older = useAgentRuntime(agentRuntimeId, olderVersion, Boolean(olderVersion));
  const [isDeleting, setIsDeleting] = useState(false);
  const runtime = latest.data;

  if (isNotFound(latest.error)) return <AgentNotFound id={agentRuntimeId} />;

  function showVersion(version: string): void {
    const shownVersion = version === latestVersion ? undefined : version;
    navigate(runtimePaths.agent(agentRuntimeId, shownVersion), { replace: true });
  }

  function versionContent(shown: AgentRuntime) {
    return (
      <SpaceBetween size="l">
        <AgentDetails runtime={shown} latestVersion={latestVersion} onVersionChange={showVersion} />
        <RuntimeConfiguration runtime={shown} />
        <EnvironmentVariables runtime={shown} />
        {shown.fileSystems.length > 0 && (
          <FileSystemsTable
            fileSystems={shown.fileSystems}
            variant="container"
            header={<Header counter={`(${shown.fileSystems.length})`}>Filesystems</Header>}
          />
        )}
      </SpaceBetween>
    );
  }

  function renderVersion() {
    if (!runtime) return null;
    if (!olderVersion) return versionContent(runtime);
    if (isNotFound(older.error)) {
      return (
        <Alert
          type="warning"
          header={`Version ${olderVersion} not found`}
          action={<Button onClick={() => showVersion(latestVersion)}>View latest version</Button>}
        >
          Agent {runtime.name} has no version {olderVersion}. Version {latestVersion} is the latest
          version.
        </Alert>
      );
    }
    if (older.error) {
      return (
        <ResourceErrorAlert
          error={older.error}
          resourceLabel={`version ${olderVersion}`}
          onRetry={() => void older.refetch()}
        />
      );
    }
    if (!older.data) return <LoadingState text={`Loading version ${olderVersion}`} />;
    return versionContent(older.data);
  }

  function renderContent() {
    if (latest.error) {
      return (
        <ResourceErrorAlert
          error={latest.error}
          resourceLabel="agent"
          onRetry={() => void latest.refetch()}
        />
      );
    }
    if (latest.isPending || !runtime) return <LoadingState text="Loading agent" />;
    return (
      <SpaceBetween size="l">
        {olderVersion && !isNotFound(older.error) && (
          <Alert
            type="info"
            action={<Button onClick={() => showVersion(latestVersion)}>View latest version</Button>}
          >
            You are viewing version {olderVersion}. Version {latestVersion} is the latest version.
          </Alert>
        )}
        {renderVersion()}
        <EndpointsTable agentRuntimeId={runtime.id} latestVersion={latestVersion} />
        <ResourceTags arn={runtime.arn} resourceType="agent" />
      </SpaceBetween>
    );
  }

  const isGoing = runtime?.status === 'DELETING';
  return (
    <ContentLayout
      header={
        <Header
          variant="h1"
          actions={
            runtime && (
              <SpaceBetween direction="horizontal" size="xs">
                <Button disabled={isGoing} onClick={() => setIsDeleting(true)}>
                  Delete
                </Button>
                <Button
                  disabled={isGoing}
                  onClick={() => navigate(runtimePaths.updateAgent(runtime.id))}
                >
                  Update agent
                </Button>
                <Button
                  variant="primary"
                  disabled={isGoing}
                  onClick={() => navigate(runtimePaths.testAgent(runtime.id))}
                >
                  Test agent
                </Button>
              </SpaceBetween>
            )
          }
        >
          {runtime?.name ?? agentRuntimeId}
        </Header>
      }
    >
      {renderContent()}
      {isDeleting && runtime && (
        <DeleteAgentModal
          agent={runtime}
          onDismiss={() => setIsDeleting(false)}
          onDeleted={() => navigate(runtimePaths.agents)}
        />
      )}
    </ContentLayout>
  );
}
