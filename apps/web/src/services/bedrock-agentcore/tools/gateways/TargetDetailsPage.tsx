import Alert from '@cloudscape-design/components/alert';
import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import ContentLayout from '@cloudscape-design/components/content-layout';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs, {
  type KeyValuePairsProps,
} from '@cloudscape-design/components/key-value-pairs';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { formatJsonText } from '../../components/exact-json';

import { isNotFound } from '../../../../api/client';
import { JsonBlock } from '../../../../components/JsonBlock';
import { LoadingState } from '../../../../components/LoadingState';
import { NotFoundState } from '../../../../components/NotFoundState';
import { ResourceErrorAlert } from '../../../../components/ResourceErrorAlert';
import { EMPTY_VALUE } from '../../../../config';
import { useNotifications, useReportError } from '../../../../shell/notifications';
import { formatDateTime } from '../../../../utils/format';
import { formatList } from '../../components/value-lists';
import { DeleteResourceModal } from '../components/DeleteResourceModal';
import { StatusCell } from '../components/StatusCell';
import {
  canSynchronize,
  formatApiKeyLocation,
  formatJson,
  formatOutboundAuth,
  formatTargetType,
  isSettling,
} from '../tools-format';
import { toolsPaths } from '../tools-paths';
import { useDeleteTarget, useSynchronizeTarget, useTarget } from '../tools-queries';
import type { OutboundAuth, Target } from '../tools-types';
import { isWithoutAuth } from './target-form';

function configurationItems(target: Target): KeyValuePairsProps.Item[] {
  const configuration = target.configuration;
  const items: KeyValuePairsProps.Item[] = [
    { label: 'Target type', value: formatTargetType(target.targetType) },
  ];
  if (configuration.type === 'LAMBDA') {
    items.push({ label: 'Lambda ARN', value: configuration.lambdaArn ?? EMPTY_VALUE });
  }
  if (configuration.type === 'MCP_SERVER') {
    items.push({ label: 'MCP endpoint', value: configuration.endpoint ?? EMPTY_VALUE });
  }
  return items;
}

function TargetConfiguration({ target }: { target: Target }) {
  const configuration = target.configuration;
  return (
    <Container header={<Header variant="h2">Target configuration</Header>}>
      <SpaceBetween size="l">
        <KeyValuePairs columns={2} items={configurationItems(target)} />
        {configuration.toolSchema && (
          <JsonBlock
            label="Tool schema"
            text={formatJson(configuration.toolSchema)}
            showCopyButton
          />
        )}
        {configuration.openApiSchema !== null && (
          <JsonBlock
            label="OpenAPI schema"
            text={formatJsonText(configuration.openApiSchema)}
            showCopyButton
          />
        )}
      </SpaceBetween>
    </Container>
  );
}

function outboundAuthItems(auth: OutboundAuth): KeyValuePairsProps.Item[] {
  const items: KeyValuePairsProps.Item[] = [
    { label: 'Type', value: formatOutboundAuth(auth.type) },
  ];
  if (auth.iamService) items.push({ label: 'Service', value: auth.iamService });
  if (auth.providerArn) items.push({ label: 'Credential provider ARN', value: auth.providerArn });
  if (auth.type === 'OAUTH') items.push({ label: 'Scopes', value: formatList(auth.scopes) });
  if (auth.type === 'API_KEY') {
    items.push(
      { label: 'Location', value: formatApiKeyLocation(auth.location) },
      { label: 'Parameter name', value: auth.parameterName ?? EMPTY_VALUE },
      { label: 'Prefix', value: auth.prefix ?? EMPTY_VALUE },
    );
  }
  return items;
}

/** Built without a capture: the target's settings; Synchronize works on MCP servers only. */
export function TargetDetailsPage() {
  const { gatewayId = '', targetId = '' } = useParams();
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const { data: target, error, isPending, refetch } = useTarget(gatewayId, targetId);
  const deleteTarget = useDeleteTarget(gatewayId);
  const synchronize = useSynchronizeTarget(gatewayId);
  const [isDeleting, setIsDeleting] = useState(false);
  const busy = !target || isSettling(target.status);

  if (isNotFound(error)) {
    return (
      <NotFoundState
        title="Target not found"
        message={`Target ${targetId} does not exist in the emulator.`}
        backHref={toolsPaths.gateway(gatewayId)}
        backText="Go to the gateway"
      />
    );
  }

  function startSynchronize(current: Target): void {
    synchronize.mutate(current.id, {
      onSuccess: () => notify({ type: 'info', content: `Synchronizing target ${current.name}.` }),
      onError: (syncError) =>
        reportError(syncError, `Failed to synchronize target ${current.name}`),
    });
  }

  function renderContent() {
    if (error) {
      return (
        <ResourceErrorAlert error={error} resourceLabel="target" onRetry={() => void refetch()} />
      );
    }
    if (isPending || !target) return <LoadingState text="Loading target" />;
    return (
      <SpaceBetween size="l">
        {target.statusReasons.length > 0 && (
          <Alert type={target.status === 'FAILED' ? 'error' : 'info'} header="Status reasons">
            {target.statusReasons.join(' ')}
          </Alert>
        )}
        <Container header={<Header variant="h2">Target details</Header>}>
          <KeyValuePairs
            columns={3}
            items={[
              { label: 'Name', value: target.name },
              { label: 'Target ID', value: target.id },
              { label: 'Status', value: <StatusCell status={target.status} /> },
              { label: 'Target type', value: formatTargetType(target.targetType) },
              { label: 'Description', value: target.description ?? EMPTY_VALUE },
              { label: 'Created', value: formatDateTime(target.createdAt) },
              { label: 'Last updated', value: formatDateTime(target.updatedAt) },
              { label: 'Last synchronized', value: formatDateTime(target.lastSynchronizedAt) },
            ]}
          />
        </Container>
        <TargetConfiguration target={target} />
        <Container header={<Header variant="h2">Outbound Auth</Header>}>
          {target.outboundAuth.every((auth) => isWithoutAuth(target, auth)) ? (
            formatOutboundAuth('NONE')
          ) : (
            <SpaceBetween size="l">
              {target.outboundAuth.map((auth, index) => (
                <KeyValuePairs key={index} columns={3} items={outboundAuthItems(auth)} />
              ))}
            </SpaceBetween>
          )}
        </Container>
      </SpaceBetween>
    );
  }

  return (
    <ContentLayout
      header={
        <Header
          variant="h1"
          actions={
            <SpaceBetween direction="horizontal" size="xs">
              <Button
                disabled={busy}
                onClick={() => navigate(toolsPaths.editTarget(gatewayId, targetId))}
              >
                Edit
              </Button>
              <Button disabled={busy} onClick={() => setIsDeleting(true)}>
                Delete
              </Button>
              {target && canSynchronize(target.targetType) && (
                <Button
                  variant="primary"
                  disabled={busy}
                  loading={synchronize.isPending}
                  onClick={() => startSynchronize(target)}
                >
                  Synchronize
                </Button>
              )}
            </SpaceBetween>
          }
        >
          {target?.name ?? targetId}
        </Header>
      }
    >
      {renderContent()}
      {isDeleting && target && (
        <DeleteResourceModal
          label="target"
          title="Target"
          name={target.name}
          isDeleting={deleteTarget.isPending}
          deleteResource={() => deleteTarget.mutateAsync(target.id)}
          onDismiss={() => setIsDeleting(false)}
          onDeleted={() => navigate(toolsPaths.gateway(gatewayId))}
        />
      )}
    </ContentLayout>
  );
}
