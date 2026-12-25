import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import ContentLayout from '@cloudscape-design/components/content-layout';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import Link from '@cloudscape-design/components/link';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Spinner from '@cloudscape-design/components/spinner';
import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { isNotFound } from '../../../../api/client';
import { CopyableValue } from '../../../../components/CopyableValue';
import { InfoLink } from '../../../../components/InfoLink';
import { ResourceErrorAlert } from '../../../../components/ResourceErrorAlert';
import { TypedConfirmationModal } from '../../../../components/TypedConfirmationModal';
import { EMPTY_VALUE } from '../../../../config';
import { useNotifications, useReportError } from '../../../../shell/notifications';
import { useUserPool } from '../../cognito-queries';
import { applicationsPaths, cognitoDomainUrl } from '../applications-paths';
import { useDeleteDomain, useDomain } from '../applications-queries';
import type { PoolDomain } from '../applications-types';
import { PoolNotFoundState } from '../../components/PoolNotFoundState';
import { CustomDomainContainer } from './CustomDomainContainer';
import { brandingVersionLabel, issuerTypeLabel } from './domain-options';

const DOMAIN_DESCRIPTION =
  'Configure a service-owned prefix domain for managed login. User pool domains provide ' +
  'service for managed login pages, third-party IdP authentication, and OIDC IdP functions.';
// Verbatim, with the console's grammar
const ISSUER_DESCRIPTION =
  'Configure the issuer type for your user pool OIDC well-known endpoints. User pools can have ' +
  'a Original or Updated issuer configuration.';
const COLUMNS = 2;

function DeleteDomainModal({
  poolId,
  domain,
  onDismiss,
}: {
  poolId: string;
  domain: PoolDomain;
  onDismiss: () => void;
}) {
  const { notify } = useNotifications();
  const reportError = useReportError();
  const deleteDomain = useDeleteDomain(poolId);

  function confirmDelete(): void {
    deleteDomain.mutate(undefined, {
      onSuccess: () => notify({ type: 'success', content: `Domain ${domain.prefix} deleted.` }),
      onError: (error) => reportError(error, 'Failed to delete the Cognito domain'),
      onSettled: onDismiss,
    });
  }

  return (
    <TypedConfirmationModal
      visible
      title="Delete Cognito domain?"
      confirmationText={domain.prefix}
      fieldLabel="To confirm deletion, enter the domain prefix in the text input field."
      confirmLabel="Delete"
      loading={deleteDomain.isPending}
      onConfirm={confirmDelete}
      onDismiss={onDismiss}
    >
      Delete <b>{cognitoDomainUrl(domain.prefix)}</b>? Managed login pages and the OAuth 2.0
      endpoints on this domain stop working.
    </TypedConfirmationModal>
  );
}

function CognitoDomainContainer({ poolId }: { poolId: string }) {
  const navigate = useNavigate();
  const { data: domain, error, isPending, refetch } = useDomain(poolId);
  // Kept apart from the query, which has no domain any more before the dialog is done
  const [deletingDomain, setDeletingDomain] = useState<PoolDomain | null>(null);

  const actions = domain ? (
    <SpaceBetween direction="horizontal" size="xs">
      <Button
        ariaLabel="Edit Cognito domain"
        onClick={() => navigate(applicationsPaths.editDomain(poolId))}
      >
        Edit
      </Button>
      <Button ariaLabel="Delete Cognito domain" onClick={() => setDeletingDomain(domain)}>
        Delete
      </Button>
    </SpaceBetween>
  ) : (
    <Button disabled={isPending} onClick={() => navigate(applicationsPaths.createDomain(poolId))}>
      Create Cognito domain
    </Button>
  );

  return (
    <Container
      header={
        <Header
          variant="h2"
          info={<InfoLink topic="Cognito domain" />}
          description={DOMAIN_DESCRIPTION}
          actions={error ? undefined : actions}
        >
          Cognito domain
        </Header>
      }
    >
      {error && !isNotFound(error) && (
        <ResourceErrorAlert error={error} resourceLabel="domain" onRetry={() => void refetch()} />
      )}
      {isPending && <Spinner />}
      {!error && !isPending && (
        <KeyValuePairs
          columns={COLUMNS}
          items={[
            {
              label: 'Domain',
              value: domain ? (
                <CopyableValue label="Domain" value={cognitoDomainUrl(domain.prefix)} />
              ) : (
                EMPTY_VALUE
              ),
            },
            {
              label: 'Branding version',
              value: domain ? brandingVersionLabel(domain.managedLoginVersion) : EMPTY_VALUE,
            },
          ]}
        />
      )}
      {deletingDomain && (
        <DeleteDomainModal
          poolId={poolId}
          domain={deletingDomain}
          onDismiss={() => setDeletingDomain(null)}
        />
      )}
    </Container>
  );
}

function IssuerContainer({ poolId }: { poolId: string }) {
  const navigate = useNavigate();
  const { data: pool, error, isPending, refetch } = useUserPool(poolId);
  return (
    <Container
      header={
        <Header
          variant="h2"
          info={<InfoLink topic="Issuer" />}
          description={ISSUER_DESCRIPTION}
          actions={
            <Button
              ariaLabel="Edit issuer"
              disabled={!pool}
              onClick={() => navigate(applicationsPaths.editIssuer(poolId))}
            >
              Edit
            </Button>
          }
        >
          Issuer
        </Header>
      }
    >
      {error && !isNotFound(error) && (
        <ResourceErrorAlert error={error} resourceLabel="issuer" onRetry={() => void refetch()} />
      )}
      {isPending && <Spinner />}
      {pool && (
        <KeyValuePairs
          columns={COLUMNS}
          items={[
            { label: 'Issuer type', value: issuerTypeLabel(pool.issuerType) },
            {
              label: 'Token signing key URL',
              value: (
                <CopyableValue label="token signing key URL" value={pool.tokenSigningKeyUrl}>
                  <Link href={pool.tokenSigningKeyUrl} external>
                    {pool.tokenSigningKeyUrl}
                  </Link>
                </CopyableValue>
              ),
            },
          ]}
        />
      )}
    </Container>
  );
}

/** Capture admin/cognito/15-domain. */
export function DomainPage() {
  const { poolId = '' } = useParams();
  const { error } = useUserPool(poolId);

  if (isNotFound(error)) return <PoolNotFoundState poolId={poolId} />;

  return (
    <ContentLayout header={<Header variant="h1">Domain</Header>}>
      <SpaceBetween size="l">
        <CognitoDomainContainer poolId={poolId} />
        <CustomDomainContainer poolId={poolId} />
        <IssuerContainer poolId={poolId} />
      </SpaceBetween>
    </ContentLayout>
  );
}
