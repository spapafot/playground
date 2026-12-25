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

import { isNotFound } from '../../../../api/client';
import { CopyableValue } from '../../../../components/CopyableValue';
import { LoadingState } from '../../../../components/LoadingState';
import { NotFoundState } from '../../../../components/NotFoundState';
import { ResourceErrorAlert } from '../../../../components/ResourceErrorAlert';
import { EMPTY_VALUE } from '../../../../config';
import { formatDateTime } from '../../../../utils/format';
import { formatCustomClaim } from '../../components/jwt-authorizer';
import { formatList } from '../../components/value-lists';
import { StatusCell } from '../components/StatusCell';
import { formatAuthorizer, isSettling } from '../tools-format';
import { toolsPaths } from '../tools-paths';
import { useGateway } from '../tools-queries';
import type { Gateway } from '../tools-types';
import { DeleteGatewayModal } from './DeleteGatewayModal';
import { TargetsTable } from './TargetsTable';

function gatewayItems(gateway: Gateway): KeyValuePairsProps.Item[] {
  const items: KeyValuePairsProps.Item[] = [
    { label: 'Name', value: gateway.name },
    { label: 'Gateway ID', value: gateway.id },
    { label: 'Gateway ARN', value: <CopyableValue label="Gateway ARN" value={gateway.arn} /> },
    { label: 'Status', value: <StatusCell status={gateway.status} /> },
    {
      label: 'Gateway URL',
      value: gateway.url ? <CopyableValue label="Gateway URL" value={gateway.url} /> : EMPTY_VALUE,
    },
    { label: 'Description', value: gateway.description ?? EMPTY_VALUE },
    { label: 'Protocol type', value: gateway.protocolType ?? EMPTY_VALUE },
    { label: 'Inbound Auth', value: formatAuthorizer(gateway.authorizerType) },
    { label: 'Service role', value: gateway.roleArn ?? EMPTY_VALUE },
  ];
  if (gateway.jwt) {
    items.push(
      { label: 'Discovery URL', value: gateway.jwt.discoveryUrl },
      { label: 'Allowed audiences', value: formatList(gateway.jwt.allowedAudiences) },
      { label: 'Allowed clients', value: formatList(gateway.jwt.allowedClients) },
      { label: 'Allowed scopes', value: formatList(gateway.jwt.allowedScopes) },
      {
        label: 'Required claims',
        value: formatList(gateway.jwt.customClaims.map(formatCustomClaim)),
      },
    );
  }
  items.push(
    { label: 'Created', value: formatDateTime(gateway.createdAt) },
    { label: 'Last updated', value: formatDateTime(gateway.updatedAt) },
  );
  return items;
}

/** Built without a capture: the gateway's settings and its targets. */
export function GatewayDetailsPage() {
  const { gatewayId = '' } = useParams();
  const navigate = useNavigate();
  const { data: gateway, error, isPending, refetch } = useGateway(gatewayId);
  const [isDeleting, setIsDeleting] = useState(false);
  const busy = !gateway || isSettling(gateway.status);

  if (isNotFound(error)) {
    return (
      <NotFoundState
        title="Gateway not found"
        message={`Gateway ${gatewayId} does not exist in the emulator.`}
        backHref={toolsPaths.gateways()}
        backText="Go to Gateways"
      />
    );
  }

  function renderContent() {
    if (error) {
      return (
        <ResourceErrorAlert error={error} resourceLabel="gateway" onRetry={() => void refetch()} />
      );
    }
    if (isPending || !gateway) return <LoadingState text="Loading gateway" />;
    return (
      <SpaceBetween size="l">
        {gateway.statusReasons.length > 0 && (
          <Alert type="warning" header="Status reasons">
            {gateway.statusReasons.join(' ')}
          </Alert>
        )}
        <Container header={<Header variant="h2">Gateway details</Header>}>
          <KeyValuePairs columns={3} items={gatewayItems(gateway)} />
        </Container>
        <TargetsTable gatewayId={gateway.id} disabled={busy} />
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
              <Button disabled={busy} onClick={() => setIsDeleting(true)}>
                Delete
              </Button>
              <Button
                variant="primary"
                disabled={busy}
                onClick={() => navigate(toolsPaths.editGateway(gatewayId))}
              >
                Edit
              </Button>
            </SpaceBetween>
          }
        >
          {gateway?.name ?? gatewayId}
        </Header>
      }
    >
      {renderContent()}
      {isDeleting && gateway && (
        <DeleteGatewayModal
          gatewayId={gateway.id}
          gatewayName={gateway.name}
          onDismiss={() => setIsDeleting(false)}
          onDeleted={() => navigate(toolsPaths.gateways())}
        />
      )}
    </ContentLayout>
  );
}
