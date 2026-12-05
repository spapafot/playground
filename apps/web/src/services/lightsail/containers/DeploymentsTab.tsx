import Alert from '@cloudscape-design/components/alert';
import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import Form from '@cloudscape-design/components/form';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import SpaceBetween from '@cloudscape-design/components/space-between';
import StatusIndicator, {
  type StatusIndicatorProps,
} from '@cloudscape-design/components/status-indicator';
import Table from '@cloudscape-design/components/table';
import { useState } from 'react';

import { EmptyState } from '../../../components/EmptyState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { EMPTY_VALUE } from '../../../config';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { formatDateTime } from '../../../utils/format';
import { formatState, stateIndicatorType } from '../lightsail-format';
import { formatCommand } from './containers-format';
import {
  isContainerServiceTransitional,
  useContainerDeployments,
  useCreateDeployment,
} from './containers-queries';
import type {
  ContainerDeployment,
  ContainerPublicEndpoint,
  ContainerServiceDetail,
  DeploymentContainer,
} from './containers-types';
import { DeploymentFields } from './DeploymentFields';
import {
  type DeploymentDraft,
  deploymentDraftFrom,
  toDeploymentInput,
  validateDeploymentDraft,
} from './deployment-form';

const DISABLED_STATE = 'DISABLED';

/** Deployment states: ACTIVATING is in progress, INACTIVE stopped, FAILED an error. */
function deploymentIndicatorType(state: string): StatusIndicatorProps.Type {
  return state === 'ACTIVATING' ? 'in-progress' : stateIndicatorType(state);
}

function DeploymentState({ state }: { state: string }) {
  return (
    <StatusIndicator type={deploymentIndicatorType(state)}>{formatState(state)}</StatusIndicator>
  );
}

function formatSeconds(seconds: number | null): string {
  if (seconds === null) return EMPTY_VALUE;
  return `${seconds} ${seconds === 1 ? 'second' : 'seconds'}`;
}

function orDash(value: number | string | null): string {
  return value === null || value === '' ? EMPTY_VALUE : String(value);
}

function ContainerDetails({ container }: { container: DeploymentContainer }) {
  return (
    <Container header={<Header variant="h3">{container.containerName}</Header>}>
      <KeyValuePairs
        columns={4}
        items={[
          { label: 'Image', value: container.image },
          {
            label: 'Launch command',
            value: container.command.length > 0 ? formatCommand(container.command) : EMPTY_VALUE,
          },
          {
            label: 'Environment variables',
            value:
              container.environment.length > 0 ? (
                <SpaceBetween size="xxxs">
                  {container.environment.map(({ key, value }) => (
                    <Box key={key} variant="code">{`${key}=${value}`}</Box>
                  ))}
                </SpaceBetween>
              ) : (
                EMPTY_VALUE
              ),
          },
          {
            label: 'Open ports',
            value:
              container.ports.length > 0
                ? container.ports.map(({ port, protocol }) => `${port} (${protocol})`).join(', ')
                : EMPTY_VALUE,
          },
        ]}
      />
    </Container>
  );
}

function PublicEndpointDetails({ endpoint }: { endpoint: ContainerPublicEndpoint | null }) {
  return (
    <Container header={<Header variant="h3">Public endpoint</Header>}>
      {endpoint ? (
        <KeyValuePairs
          columns={4}
          items={[
            { label: 'Container', value: endpoint.containerName },
            { label: 'Port', value: String(endpoint.containerPort) },
            { label: 'Health check path', value: orDash(endpoint.healthCheck?.path ?? null) },
            { label: 'Success codes', value: orDash(endpoint.healthCheck?.successCodes ?? null) },
            {
              label: 'Healthy threshold',
              value: orDash(endpoint.healthCheck?.healthyThreshold ?? null),
            },
            {
              label: 'Unhealthy threshold',
              value: orDash(endpoint.healthCheck?.unhealthyThreshold ?? null),
            },
            {
              label: 'Timeout',
              value: formatSeconds(endpoint.healthCheck?.timeoutSeconds ?? null),
            },
            {
              label: 'Interval',
              value: formatSeconds(endpoint.healthCheck?.intervalSeconds ?? null),
            },
          ]}
        />
      ) : (
        <Box variant="p">
          No container is the public endpoint of this deployment, so the public domain answers 404.
        </Box>
      )}
    </Container>
  );
}

function CurrentDeployment({
  deployment,
  canEdit,
  onEdit,
}: {
  deployment: ContainerDeployment | null;
  canEdit: boolean;
  onEdit: () => void;
}) {
  if (!deployment) {
    return (
      <Container header={<Header variant="h2">Current deployment</Header>}>
        <EmptyState
          title="No deployment"
          description="A deployment specifies the containers you want to launch on your container service, and their configuration."
          action={
            <Button variant="primary" disabled={!canEdit} onClick={onEdit}>
              Create your first deployment
            </Button>
          }
        />
      </Container>
    );
  }
  return (
    <Container
      header={
        <Header
          variant="h2"
          description={`Version ${deployment.version}, created ${formatDateTime(deployment.createdAt)}`}
          actions={
            <Button disabled={!canEdit} onClick={onEdit}>
              Modify your deployment
            </Button>
          }
        >
          Current deployment
        </Header>
      }
    >
      <SpaceBetween size="l">
        {deployment.containers.map((container) => (
          <ContainerDetails key={container.containerName} container={container} />
        ))}
        <PublicEndpointDetails endpoint={deployment.publicEndpoint} />
      </SpaceBetween>
    </Container>
  );
}

function DeploymentVersions({ serviceName }: { serviceName: string }) {
  const deployments = useContainerDeployments(serviceName);
  if (deployments.error) {
    return (
      <ResourceErrorAlert
        error={deployments.error}
        resourceLabel="the deployment versions"
        onRetry={() => void deployments.refetch()}
      />
    );
  }
  const items = deployments.data ?? [];
  return (
    <Table
      header={
        <Header
          variant="h2"
          counter={deployments.data ? `(${items.length})` : undefined}
          description="Every deployment of this container service, newest first."
        >
          Deployment versions
        </Header>
      }
      items={items}
      trackBy="version"
      loading={deployments.isPending}
      loadingText="Loading deployment versions"
      columnDefinitions={[
        { id: 'version', header: 'Version', cell: (item) => `Version ${item.version}` },
        { id: 'state', header: 'State', cell: (item) => <DeploymentState state={item.state} /> },
        {
          id: 'containers',
          header: 'Containers',
          cell: (item) =>
            item.containers
              .map((container) => `${container.containerName} (${container.image})`)
              .join(', ') || EMPTY_VALUE,
        },
        { id: 'created', header: 'Created', cell: (item) => formatDateTime(item.createdAt) },
      ]}
      empty={
        <EmptyState
          title="No deployments"
          description="This container service has no deployments yet."
        />
      }
    />
  );
}

/**
 * The Deployments tab (built without a capture): the current deployment, the deployment form
 * behind "Modify your deployment" / "Create your first deployment", and the versions table.
 */
export function DeploymentsTab({ service }: { service: ContainerServiceDetail }) {
  const createDeployment = useCreateDeployment();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const [draft, setDraft] = useState<DeploymentDraft | null>(null);
  const [isSubmitted, setSubmitted] = useState(false);
  const canEdit = !isContainerServiceTransitional(service.state);
  const errors = draft ? validateDeploymentDraft(draft) : null;
  const isFirst = service.currentDeployment === null;

  function startEditing(): void {
    setDraft(deploymentDraftFrom(service.currentDeployment));
    setSubmitted(false);
  }

  function deploy(): void {
    setSubmitted(true);
    if (!draft || errors) return;
    createDeployment.mutate(
      { name: service.name, deployment: toDeploymentInput(draft) },
      {
        onSuccess: (updated) => {
          const version = updated.nextDeployment?.version;
          notify({
            type: 'success',
            content: version
              ? `Deploying version ${version} of ${service.name}.`
              : `Deploying ${service.name}.`,
          });
          setDraft(null);
        },
        onError: (error) => reportError(error, `Failed to deploy ${service.name}`),
      },
    );
  }

  if (draft) {
    return (
      <Form
        header={
          <Header variant="h2">
            {isFirst ? 'Create your first deployment' : 'Modify your deployment'}
          </Header>
        }
        actions={
          <SpaceBetween direction="horizontal" size="xs">
            <Button variant="link" onClick={() => setDraft(null)}>
              Cancel
            </Button>
            <Button variant="primary" loading={createDeployment.isPending} onClick={deploy}>
              Save and deploy
            </Button>
          </SpaceBetween>
        }
      >
        <SpaceBetween size="l">
          {service.state === DISABLED_STATE && (
            <Alert type="info">
              This container service is disabled. The new deployment starts when you enable it.
            </Alert>
          )}
          <DeploymentFields
            draft={draft}
            onChange={setDraft}
            errors={isSubmitted ? errors : null}
          />
        </SpaceBetween>
      </Form>
    );
  }

  return (
    <SpaceBetween size="l">
      {service.nextDeployment && (
        <Alert type="info">
          {service.state === DISABLED_STATE ? (
            `Version ${service.nextDeployment.version} starts when you enable this container service.`
          ) : (
            <StatusIndicator type="in-progress">
              {`Version ${service.nextDeployment.version} is being deployed.`}
            </StatusIndicator>
          )}
        </Alert>
      )}
      <CurrentDeployment
        deployment={service.currentDeployment}
        canEdit={canEdit}
        onEdit={startEditing}
      />
      <DeploymentVersions serviceName={service.name} />
    </SpaceBetween>
  );
}
