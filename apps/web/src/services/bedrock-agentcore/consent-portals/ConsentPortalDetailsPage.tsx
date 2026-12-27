import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import ContentLayout from '@cloudscape-design/components/content-layout';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import Link from '@cloudscape-design/components/link';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { isNotFound } from '../../../api/client';
import { CopyableValue } from '../../../components/CopyableValue';
import { DeleteResourceModal } from '../../../components/DeleteResourceModal';
import { LoadingState } from '../../../components/LoadingState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { EMPTY_VALUE } from '../../../config';
import { formatDateTime } from '../../../utils/format';
import { agentCorePaths } from '../agentcore-paths';
import { GatewayLink, ReferenceLink } from '../components/ReferenceLink';
import { formatList } from '../components/value-lists';
import { StatusCell } from '../identity-memory/components/StatusCell';
import { formatOptional } from '../identity-memory/identity-memory-format';
import { identityMemoryPaths } from '../identity-memory/identity-memory-paths';
import { useOAuthClients } from '../identity-memory/identity-memory-queries';
import { idOfArn } from '../optimizations/optimizations-format';
import { isSettling, NO_CHANGE_WHILE_SETTLING, toolStatus } from '../tools/tools-format';
import { PORTAL_LIMITATION } from './consent-portal-form';
import { ConsentPortalNotFound } from './ConsentPortalNotFound';
import { consentPortalPaths } from './consent-portals-paths';
import { useConsentPortal, useDeleteConsentPortal } from './consent-portals-queries';
import type { ConsentPortal } from './consent-portals-types';

function Details({ portal }: { portal: ConsentPortal }) {
  const { gatewayId, statusReason, url } = portal;
  return (
    <Container header={<Header variant="h2">Consent portal details</Header>}>
      <KeyValuePairs
        columns={3}
        items={[
          { label: 'Consent portal ID', value: portal.id },
          { label: 'ARN', value: <CopyableValue label="ARN" value={portal.arn} /> },
          { label: 'Description', value: formatOptional(portal.description) },
          { label: 'Status', value: <StatusCell status={toolStatus(portal.status)} /> },
          ...(statusReason ? [{ label: 'Status reason', value: statusReason }] : []),
          {
            label: 'Gateway',
            value: gatewayId ? <GatewayLink id={gatewayId} /> : EMPTY_VALUE,
          },
          {
            label: 'Consent portal URL',
            value: url ? (
              <CopyableValue label="consent portal URL" value={url}>
                <Link external href={url}>
                  {url}
                </Link>
              </CopyableValue>
            ) : (
              EMPTY_VALUE
            ),
          },
          { label: 'Service role ARN', value: formatOptional(portal.roleArn) },
          { label: 'Created date', value: formatDateTime(portal.createdAt) },
          { label: 'Last updated', value: formatDateTime(portal.updatedAt) },
        ]}
      />
    </Container>
  );
}

function IdentityProvider({ portal }: { portal: ConsentPortal }) {
  const { credentialProviderArn, scopes, audience } = portal.identityProvider;
  const clientName = idOfArn(credentialProviderArn);
  const { data: clients } = useOAuthClients();
  return (
    <Container header={<Header variant="h2">IdP credential configurations</Header>}>
      <KeyValuePairs
        columns={3}
        items={[
          {
            label: 'IdP credential provider',
            value: (
              <ReferenceLink
                href={identityMemoryPaths.oauthClient(clientName)}
                name={clientName}
                isDeleted={
                  clients !== undefined && !clients.some(({ arn }) => arn === credentialProviderArn)
                }
              />
            ),
          },
          { label: 'Scopes', value: formatList(scopes) },
          { label: 'Audience', value: formatOptional(audience) },
        ]}
      />
    </Container>
  );
}

function PortalActions({ portal }: { portal: ConsentPortal }) {
  const { id, name, status } = portal;
  const navigate = useNavigate();
  const deletePortal = useDeleteConsentPortal();
  const [isDeleting, setIsDeleting] = useState(false);
  const isBusy = isSettling(status);
  const disabledReason = isBusy ? NO_CHANGE_WHILE_SETTLING : undefined;
  return (
    <>
      <SpaceBetween direction="horizontal" size="xs">
        <Button
          disabled={isBusy}
          disabledReason={disabledReason}
          onClick={() => setIsDeleting(true)}
        >
          Delete
        </Button>
        <Button
          disabled={isBusy}
          disabledReason={disabledReason}
          onClick={() => navigate(consentPortalPaths.editPortal(id))}
        >
          Edit
        </Button>
      </SpaceBetween>
      {isDeleting && (
        <DeleteResourceModal
          resourceType="consent portal"
          name={name}
          deletion={deletePortal}
          variables={id}
          onDismiss={() => setIsDeleting(false)}
          onDeleted={() => navigate(agentCorePaths.outboundAuth)}
        />
      )}
    </>
  );
}

/** Built without a capture. */
export function ConsentPortalDetailsPage() {
  const { portalId = '' } = useParams();
  const { data: portal, error, refetch } = useConsentPortal(portalId);

  if (isNotFound(error)) return <ConsentPortalNotFound id={portalId} />;

  function renderContent() {
    if (error) {
      return (
        <ResourceErrorAlert
          error={error}
          resourceLabel="consent portal"
          onRetry={() => void refetch()}
        />
      );
    }
    if (!portal) return <LoadingState text="Loading consent portal" />;
    return (
      <SpaceBetween size="l">
        <Details portal={portal} />
        <IdentityProvider portal={portal} />
      </SpaceBetween>
    );
  }

  return (
    <ContentLayout
      header={
        <Header
          variant="h1"
          description={PORTAL_LIMITATION}
          actions={portal && <PortalActions portal={portal} />}
        >
          {portal?.name ?? portalId}
        </Header>
      }
    >
      {renderContent()}
    </ContentLayout>
  );
}
