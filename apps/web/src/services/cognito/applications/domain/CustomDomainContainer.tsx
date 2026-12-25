import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Spinner from '@cloudscape-design/components/spinner';
import StatusIndicator, {
  type StatusIndicatorProps,
} from '@cloudscape-design/components/status-indicator';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { isNotFound } from '../../../../api/client';
import { CopyableValue } from '../../../../components/CopyableValue';
import { InfoLink } from '../../../../components/InfoLink';
import { ResourceErrorAlert } from '../../../../components/ResourceErrorAlert';
import { TypedConfirmationModal } from '../../../../components/TypedConfirmationModal';
import { EMPTY_VALUE } from '../../../../config';
import { useNotifications, useReportError } from '../../../../shell/notifications';
import { applicationsPaths } from '../applications-paths';
import { useCustomDomain, useDeleteCustomDomain } from '../applications-queries';
import type { CustomDomain } from '../applications-types';
import { brandingVersionLabel, domainStatusLabel } from './domain-options';

const DESCRIPTION =
  'Configure a custom domain for managed login with DNS and TLS-certificate resources that you ' +
  'own. User pool domains provide service for managed login pages, third-party IdP ' +
  'authentication, and OIDC IdP functions.';
const COLUMNS = 2;

const STATUS_TYPES: Readonly<Record<string, StatusIndicatorProps.Type>> = {
  ACTIVE: 'success',
  CREATING: 'in-progress',
  UPDATING: 'in-progress',
  DELETING: 'in-progress',
  FAILED: 'error',
};

function DeleteCustomDomainModal({
  poolId,
  domain,
  onDismiss,
}: {
  poolId: string;
  domain: CustomDomain;
  onDismiss: () => void;
}) {
  const { notify } = useNotifications();
  const reportError = useReportError();
  const deleteDomain = useDeleteCustomDomain(poolId);

  function confirmDelete(): void {
    deleteDomain.mutate(undefined, {
      onSuccess: () => notify({ type: 'success', content: `Domain ${domain.domain} deleted.` }),
      onError: (error) => reportError(error, 'Failed to delete the custom domain'),
      onSettled: onDismiss,
    });
  }

  return (
    <TypedConfirmationModal
      visible
      title="Delete custom domain?"
      confirmationText={domain.domain}
      fieldLabel="To confirm deletion, enter the domain in the text input field."
      confirmLabel="Delete"
      loading={deleteDomain.isPending}
      onConfirm={confirmDelete}
      onDismiss={onDismiss}
    >
      Delete <b>{domain.domain}</b>? Managed login pages and the OAuth 2.0 endpoints on this domain
      stop working. The ACM certificate and your DNS records are kept.
    </TypedConfirmationModal>
  );
}

function customDomainItems(domain: CustomDomain | null) {
  return [
    {
      label: 'Domain',
      value: domain ? <CopyableValue label="custom domain" value={domain.domain} /> : EMPTY_VALUE,
    },
    {
      label: 'Domain status',
      value: domain?.status ? (
        <StatusIndicator type={STATUS_TYPES[domain.status] ?? 'info'}>
          {domainStatusLabel(domain.status)}
        </StatusIndicator>
      ) : (
        EMPTY_VALUE
      ),
    },
    ...(domain
      ? [
          {
            label: 'Branding version',
            value: brandingVersionLabel(domain.managedLoginVersion),
          },
          {
            label: 'ACM certificate',
            value: domain.certificateArn ? (
              <CopyableValue label="ACM certificate" value={domain.certificateArn} />
            ) : (
              EMPTY_VALUE
            ),
          },
          {
            label: 'Alias target',
            value: domain.aliasTarget ? (
              <CopyableValue label="alias target" value={domain.aliasTarget} />
            ) : (
              EMPTY_VALUE
            ),
          },
        ]
      : []),
  ];
}

/** A user pool can have a custom domain and a prefix domain at the same time. */
export function CustomDomainContainer({ poolId }: { poolId: string }) {
  const navigate = useNavigate();
  const { data: domain, error, isPending, refetch } = useCustomDomain(poolId);
  // Kept apart from the query, which has no domain any more before the dialog is done
  const [deletingDomain, setDeletingDomain] = useState<CustomDomain | null>(null);

  const actions = domain ? (
    <SpaceBetween direction="horizontal" size="xs">
      <Button
        ariaLabel="Edit custom domain"
        onClick={() => navigate(applicationsPaths.editCustomDomain(poolId))}
      >
        Edit
      </Button>
      <Button ariaLabel="Delete custom domain" onClick={() => setDeletingDomain(domain)}>
        Delete
      </Button>
    </SpaceBetween>
  ) : (
    <Button
      disabled={isPending}
      onClick={() => navigate(applicationsPaths.createCustomDomain(poolId))}
    >
      Create domain
    </Button>
  );

  return (
    <Container
      header={
        <Header
          variant="h2"
          info={<InfoLink topic="Custom domain" />}
          description={DESCRIPTION}
          actions={error ? undefined : actions}
        >
          Custom domain
        </Header>
      }
    >
      {error && !isNotFound(error) && (
        <ResourceErrorAlert
          error={error}
          resourceLabel="custom domain"
          onRetry={() => void refetch()}
        />
      )}
      {isPending && <Spinner />}
      {!error && domain !== undefined && (
        <KeyValuePairs columns={COLUMNS} items={customDomainItems(domain)} />
      )}
      {deletingDomain && (
        <DeleteCustomDomainModal
          poolId={poolId}
          domain={deletingDomain}
          onDismiss={() => setDeletingDomain(null)}
        />
      )}
    </Container>
  );
}
