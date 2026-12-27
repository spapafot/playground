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

import { useLoadedState } from '../../../api/use-loaded-state';
import { ChangedElsewhereAlert } from '../../../components/ChangedElsewhereAlert';
import { DoubleClickGuard } from '../../../components/DoubleClickGuard';
import { EmptyState } from '../../../components/EmptyState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { EMPTY_VALUE } from '../../../config';
import { useFormFlash } from '../../../shell/use-form-flash';
import { formatDateTime } from '../../../utils/format';
import { formatState, stateIndicatorType } from '../lightsail-format';
import { lightsailQueryKeys } from '../lightsail-queries';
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
  hasNextDeployment,
  canEdit,
  onEdit,
}: {
  deployment: ContainerDeployment | null;
  /** True while a disabled service holds its first deployment back. */
  hasNextDeployment: boolean;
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
              {hasNextDeployment ? 'Modify your deployment' : 'Create your first deployment'}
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

/** A disabled service holds a new deployment back until it is enabled, so that is the newest one. */
function newestDeployment(service: ContainerServiceDetail): ContainerDeployment | null {
  return service.nextDeployment ?? service.currentDeployment;
}

interface DeploymentFormProps {
  service: ContainerServiceDetail;
  onClose: () => void;
}

/** "Modify your deployment" from the newest deployment, or "Create your first deployment". */
function DeploymentForm({ service, onClose }: DeploymentFormProps) {
  const createDeployment = useCreateDeployment();
  const flash = useFormFlash('lightsail-deployment-form');
  const { state, hasChanged, reloadAfter } = useLoadedState(
    lightsailQueryKeys.containerService(service.name),
    service,
  );
  const loadedDeployment = newestDeployment(state);
  const [draft, setDraft] = useState<DeploymentDraft>(() => deploymentDraftFrom(loadedDeployment));
  const [isSubmitted, setSubmitted] = useState(false);
  const errors = validateDeploymentDraft(draft);

  function deploy(): void {
    setSubmitted(true);
    if (errors) return;
    createDeployment.mutate(
      {
        name: service.name,
        deployment: {
          ...toDeploymentInput(draft),
          loadedVersion: loadedDeployment?.version ?? null,
        },
      },
      {
        onSuccess: (updated) => {
          const version = updated.nextDeployment?.version;
          flash.reportSuccess(
            version
              ? `Deploying version ${version} of ${service.name}.`
              : `Deploying ${service.name}.`,
          );
          onClose();
        },
        onError: (error) => {
          const wasChanged = reloadAfter(error, (newState) =>
            // The form does not show these, so it takes the new ones
            setDraft((current) => ({
              ...current,
              healthCheckTimings: deploymentDraftFrom(newestDeployment(newState))
                .healthCheckTimings,
            })),
          );
          if (!wasChanged) flash.reportFailure(error, `Failed to deploy ${service.name}`);
        },
      },
    );
  }

  return (
    <Form
      header={
        <Header variant="h2">
          {loadedDeployment ? 'Modify your deployment' : 'Create your first deployment'}
        </Header>
      }
      actions={
        <SpaceBetween direction="horizontal" size="xs">
          <Button variant="link" onClick={onClose}>
            Cancel
          </Button>
          <DoubleClickGuard>
            <Button variant="primary" loading={createDeployment.isPending} onClick={deploy}>
              Save and deploy
            </Button>
          </DoubleClickGuard>
        </SpaceBetween>
      }
    >
      <SpaceBetween size="l">
        {service.state === DISABLED_STATE && (
          <Alert type="info">
            This container service is disabled. The new deployment starts when you enable it.
          </Alert>
        )}
        <DeploymentFields draft={draft} onChange={setDraft} errors={isSubmitted ? errors : null} />
        {hasChanged && (
          <ChangedElsewhereAlert setting="The deployment">
            {loadedDeployment
              ? `Saving again deploys the containers and the public endpoint as you see them, without what version ${loadedDeployment.version} changed. The versions table still lists that version.`
              : 'Saving again deploys the containers and the public endpoint as you see them.'}
          </ChangedElsewhereAlert>
        )}
      </SpaceBetween>
    </Form>
  );
}

/**
 * The Deployments tab (built without a capture): the current deployment, the deployment form
 * behind "Modify your deployment" / "Create your first deployment", and the versions table.
 */
export function DeploymentsTab({ service }: { service: ContainerServiceDetail }) {
  const [isEditing, setIsEditing] = useState(false);
  const canEdit = !isContainerServiceTransitional(service.state);

  if (isEditing) return <DeploymentForm service={service} onClose={() => setIsEditing(false)} />;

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
        hasNextDeployment={service.nextDeployment !== null}
        canEdit={canEdit}
        onEdit={() => setIsEditing(true)}
      />
      <DeploymentVersions serviceName={service.name} />
    </SpaceBetween>
  );
}
