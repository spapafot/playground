import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import ContentLayout from '@cloudscape-design/components/content-layout';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { type ReactNode, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { isNotFound } from '../../../../api/client';
import { CopyableValue } from '../../../../components/CopyableValue';
import { LoadingState } from '../../../../components/LoadingState';
import { NotFoundState } from '../../../../components/NotFoundState';
import { ResourceErrorAlert } from '../../../../components/ResourceErrorAlert';
import { EMPTY_VALUE } from '../../../../config';
import { formatDateTime } from '../../../../utils/format';
import { formatAuthorizer, jwtAuthorizerItems } from '../../components/jwt-authorizer';
import { ResourceTags } from '../../components/ResourceTags';
import { RoleLink } from '../../components/RoleLink';
import { consentPortalPaths } from '../../consent-portals/consent-portals-paths';
import { GatewayPolicyEngineAlert } from '../../policy/GatewayPolicyEngineAlert';
import { formatPolicyEngineMode } from '../../policy/policy-format';
import { PolicyEngineLink } from '../../policy/PolicyEngineLink';
import { StatusCell } from '../components/StatusCell';
import { StatusReasons } from '../components/StatusReasons';
import { isSettling, NO_CHANGE_WHILE_SETTLING } from '../tools-format';
import { toolsPaths } from '../tools-paths';
import { useGateway } from '../tools-queries';
import type { Gateway } from '../tools-types';
import { DeleteGatewayModal } from './DeleteGatewayModal';
import { TargetsTable } from './TargetsTable';

interface SectionProps {
  gateway: Gateway;
  editButton: ReactNode;
}

/** The items go row by row, so that each of the console's settings stands in its column. */
function GatewayDetails({ gateway, editButton }: SectionProps) {
  const { policyEngine, url } = gateway;
  return (
    <Container
      header={
        <Header variant="h2" actions={editButton}>
          Gateway details
        </Header>
      }
    >
      <KeyValuePairs
        columns={4}
        items={[
          { label: 'Name', value: gateway.name },
          {
            label: 'Gateway resource ARN',
            value: <CopyableValue label="Gateway resource ARN" value={gateway.arn} />,
          },
          {
            label: 'Policy engine enforcement mode',
            value: formatPolicyEngineMode(policyEngine?.mode ?? null),
          },
          { label: 'IAM role', value: <RoleLink roleArn={gateway.roleArn} showsArn /> },
          { label: 'Gateway ID', value: <CopyableValue label="Gateway ID" value={gateway.id} /> },
          {
            label: 'Gateway resource URL',
            value: url ? <CopyableValue label="Gateway resource URL" value={url} /> : EMPTY_VALUE,
          },
          {
            label: 'Associated policy engine',
            value: policyEngine ? <PolicyEngineLink arn={policyEngine.arn} /> : EMPTY_VALUE,
          },
          { label: 'Protocol type', value: gateway.protocolType ?? EMPTY_VALUE },
          { label: 'Description', value: gateway.description ?? EMPTY_VALUE },
          { label: 'Created', value: formatDateTime(gateway.createdAt) },
          { label: 'Last updated', value: formatDateTime(gateway.updatedAt) },
          { label: 'Status', value: <StatusCell status={gateway.status} /> },
        ]}
      />
    </Container>
  );
}

function InboundAuth({ gateway, editButton }: SectionProps) {
  return (
    <Container
      header={
        <Header variant="h2" actions={editButton}>
          Inbound Auth
        </Header>
      }
    >
      <KeyValuePairs
        columns={4}
        items={[
          { label: 'Inbound Auth type', value: formatAuthorizer(gateway.authorizerType) },
          ...(gateway.jwt ? jwtAuthorizerItems(gateway.jwt) : []),
        ]}
      />
    </Container>
  );
}

function portalDisabledReason(gateway: Gateway | undefined): string | undefined {
  if (!gateway) return undefined;
  if (gateway.authorizerType !== 'CUSTOM_JWT') {
    return 'A consent portal needs a gateway with JSON Web Tokens (JWT) as inbound auth.';
  }
  return isSettling(gateway.status) ? NO_CHANGE_WHILE_SETTLING : undefined;
}

/** The settings of a gateway and its targets. The console has these on the tab "Configuration". */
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

  // One form changes both parts
  function renderEditButton(ariaLabel: string) {
    return (
      <Button
        ariaLabel={ariaLabel}
        disabled={busy}
        onClick={() => navigate(toolsPaths.editGateway(gatewayId))}
      >
        Edit
      </Button>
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
        <StatusReasons status={gateway.status} reasons={gateway.statusReasons} />
        {gateway.policyEngine && (
          <GatewayPolicyEngineAlert gateway={gateway} policyEngine={gateway.policyEngine} />
        )}
        <GatewayDetails gateway={gateway} editButton={renderEditButton('Edit gateway details')} />
        <InboundAuth gateway={gateway} editButton={renderEditButton('Edit inbound auth')} />
        <TargetsTable gatewayId={gateway.id} disabled={busy} />
        <ResourceTags arn={gateway.arn} resourceType="gateway" />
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
                disabled={busy || gateway.authorizerType !== 'CUSTOM_JWT'}
                disabledReason={portalDisabledReason(gateway)}
                onClick={() => navigate(consentPortalPaths.createPortalFor(gatewayId))}
              >
                Create consent portal
              </Button>
              <Button disabled={busy} onClick={() => setIsDeleting(true)}>
                Delete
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
