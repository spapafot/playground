import { useCollection } from '@cloudscape-design/collection-hooks';
import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table, { type TableProps } from '@cloudscape-design/components/table';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { EmptyState } from '../../../../components/EmptyState';
import { InfoLink } from '../../../../components/InfoLink';
import { RouterLink } from '../../../../components/RouterLink';
import { EMPTY_VALUE } from '../../../../config';
import { iamPaths } from '../../../iam/iam-paths';
import { findSelectedRow } from '../../selected-row';
import { ActiveStatus } from '../ActiveStatus';
import type { ConnectedProvider, IdentityPoolDetail } from '../identity-pool-types';
import { identityPoolsPaths } from '../identity-pools-paths';
import { CLAIM_MAPPING_LABELS, ROLE_SELECTION_LABELS } from '../provider-labels';
import { providerName, sourceOf } from '../provider-sources';
import { DeleteProviderModal } from '../providers/DeleteProviderModal';
import { roleNameOf } from '../role-form';
import { DeactivateGuestAccessModal } from './DeactivateGuestAccessModal';

const ACCESS_COLUMNS = 2;

function RoleLink({ roleArn }: { roleArn: string | null }) {
  if (!roleArn) return <>{EMPTY_VALUE}</>;
  const roleName = roleNameOf(roleArn);
  return <RouterLink href={iamPaths.role(roleName)}>{roleName}</RouterLink>;
}

function providerColumns(poolId: string): TableProps.ColumnDefinition<ConnectedProvider>[] {
  return [
    {
      id: 'name',
      header: 'Identity provider',
      cell: (provider) => (
        <RouterLink href={identityPoolsPaths.provider(poolId, provider.key)}>
          {providerName(provider)}
        </RouterLink>
      ),
      sortingComparator: (a, b) => providerName(a).localeCompare(providerName(b)),
      isRowHeader: true,
    },
    {
      id: 'type',
      header: 'Type',
      cell: (provider) => sourceOf(provider.kind).label,
      sortingComparator: (a, b) => sourceOf(a.kind).label.localeCompare(sourceOf(b.kind).label),
    },
    {
      id: 'clientId',
      header: 'App client ID',
      // Two app clients of one user pool have the same name in this list
      cell: (provider) => (provider.kind === 'cognito' ? provider.clientId : EMPTY_VALUE),
    },
    {
      id: 'roleSelection',
      header: 'Role selection',
      cell: (provider) =>
        provider.kind === 'developer'
          ? EMPTY_VALUE
          : ROLE_SELECTION_LABELS[provider.roleMapping?.type ?? 'Default'],
    },
    {
      id: 'claimMapping',
      header: 'Attributes for access control',
      cell: (provider) =>
        provider.kind === 'developer'
          ? EMPTY_VALUE
          : CLAIM_MAPPING_LABELS[provider.claimMapping.mode],
    },
  ];
}

function IdentityProvidersTable({ pool }: { pool: IdentityPoolDetail }) {
  const navigate = useNavigate();
  const [deletingProvider, setDeletingProvider] = useState<ConnectedProvider | null>(null);
  const addButton = (
    <Button onClick={() => navigate(identityPoolsPaths.addProvider(pool.id))}>
      Add identity provider
    </Button>
  );
  const { items, collectionProps, actions } = useCollection(pool.providers, {
    sorting: {},
    selection: { trackBy: 'key' },
  });
  const selectedProvider = findSelectedRow(pool.providers, collectionProps.selectedItems, 'key');

  return (
    <>
      <Table
        {...collectionProps}
        items={items}
        columnDefinitions={providerColumns(pool.id)}
        selectionType="single"
        trackBy="key"
        resizableColumns
        wrapLines
        enableKeyboardNavigation
        ariaLabels={{
          selectionGroupLabel: 'Items selection',
          itemSelectionLabel: (_selection, provider) => `Select ${providerName(provider)}`,
          tableLabel: 'Identity providers',
        }}
        header={
          <Header
            variant="h2"
            counter={`(${pool.providers.length})`}
            info={<InfoLink topic="Identity providers" />}
            description="Issue credentials to the users of these identity providers."
            actions={
              <SpaceBetween direction="horizontal" size="xs">
                <Button
                  // The API cannot clear the name of a developer provider
                  disabled={!selectedProvider || selectedProvider.kind === 'developer'}
                  disabledReason={
                    selectedProvider?.kind === 'developer'
                      ? 'A custom developer provider cannot be deleted.'
                      : undefined
                  }
                  onClick={() => setDeletingProvider(selectedProvider ?? null)}
                >
                  Delete
                </Button>
                {addButton}
              </SpaceBetween>
            }
          >
            Identity providers
          </Header>
        }
        empty={
          <EmptyState
            title="No identity providers"
            description="This identity pool doesn't have any identity providers."
            action={addButton}
          />
        }
      />
      {deletingProvider && (
        <DeleteProviderModal
          pool={pool}
          provider={deletingProvider}
          onDismiss={() => setDeletingProvider(null)}
          onDeleted={() => {
            setDeletingProvider(null);
            actions.setSelectedItems([]);
          }}
        />
      )}
    </>
  );
}

export function UserAccessTab({ pool }: { pool: IdentityPoolDetail }) {
  const navigate = useNavigate();
  const [isDeactivating, setIsDeactivating] = useState(false);
  return (
    <>
      <SpaceBetween size="l">
        <IdentityProvidersTable pool={pool} />
        <Container
          header={
            <Header
              variant="h2"
              info={<InfoLink topic="Authenticated access" />}
              description="Issue credentials to authenticated users from trusted identity providers."
              actions={
                <Button
                  ariaLabel="Edit authenticated access"
                  onClick={() => navigate(identityPoolsPaths.editAuthenticatedAccess(pool.id))}
                >
                  Edit
                </Button>
              }
            >
              Authenticated access
            </Header>
          }
        >
          <KeyValuePairs
            columns={ACCESS_COLUMNS}
            items={[
              {
                label: 'Status',
                value: <ActiveStatus isActive={pool.providers.length > 0} />,
              },
              {
                label: 'Authenticated role',
                value: <RoleLink roleArn={pool.authenticatedRoleArn} />,
              },
            ]}
          />
        </Container>
        <Container
          header={
            <Header
              variant="h2"
              info={<InfoLink topic="Guest access" />}
              description="Issue guest-access credentials to anyone with internet access. Use guest access with AWS resources such as public APIs and graphics assets."
              actions={
                <SpaceBetween direction="horizontal" size="xs">
                  {pool.allowUnauthenticatedIdentities && (
                    <Button
                      ariaLabel="Deactivate guest access"
                      onClick={() => setIsDeactivating(true)}
                    >
                      Deactivate
                    </Button>
                  )}
                  <Button
                    ariaLabel="Edit guest access"
                    onClick={() => navigate(identityPoolsPaths.editGuestAccess(pool.id))}
                  >
                    Edit
                  </Button>
                </SpaceBetween>
              }
            >
              Guest access
            </Header>
          }
        >
          <KeyValuePairs
            columns={ACCESS_COLUMNS}
            items={[
              {
                label: 'Status',
                value: <ActiveStatus isActive={pool.allowUnauthenticatedIdentities} />,
              },
              { label: 'Guest role', value: <RoleLink roleArn={pool.unauthenticatedRoleArn} /> },
            ]}
          />
        </Container>
      </SpaceBetween>
      {isDeactivating && (
        <DeactivateGuestAccessModal pool={pool} onDismiss={() => setIsDeactivating(false)} />
      )}
    </>
  );
}
