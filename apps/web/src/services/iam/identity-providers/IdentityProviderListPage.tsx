import Button from '@cloudscape-design/components/button';
import SpaceBetween from '@cloudscape-design/components/space-between';
import type { TableProps } from '@cloudscape-design/components/table';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { DeleteResourceModal } from '../../../components/DeleteResourceModal';
import { InfoLink } from '../../../components/InfoLink';
import { ResourceTable } from '../../../components/ResourceTable';
import { RouterLink } from '../../../components/RouterLink';
import { formatIamDate } from '../iam-format';
import { iamPaths } from '../iam-paths';
import type { IdentityProviderSummary } from './identity-providers-api';
import { useDeleteIdentityProvider, useIdentityProviders } from './identity-providers-queries';
import { PROVIDER_TYPE_LABELS } from './identity-provider-model';

type OpenModal = { kind: 'delete'; provider: IdentityProviderSummary } | null;

const COLUMN_DEFINITIONS: TableProps.ColumnDefinition<IdentityProviderSummary>[] = [
  {
    id: 'name',
    header: 'Provider',
    cell: (provider) => (
      <RouterLink href={iamPaths.identityProvider(provider.arn)}>{provider.name}</RouterLink>
    ),
    sortingField: 'name',
    isRowHeader: true,
  },
  {
    id: 'type',
    header: 'Type',
    cell: (provider) => PROVIDER_TYPE_LABELS[provider.type],
    sortingField: 'type',
  },
  {
    id: 'createDate',
    header: 'Creation time',
    cell: (provider) => formatIamDate(provider.createDate),
    sortingField: 'createDate',
  },
];

/** Built without a capture. */
export function IdentityProviderListPage() {
  const navigate = useNavigate();
  const query = useIdentityProviders();
  const deletion = useDeleteIdentityProvider();
  // The provider stays in the modal's state, so the success message survives the list refresh
  const [openModal, setOpenModal] = useState<OpenModal>(null);
  const openAdd = () => navigate(iamPaths.addIdentityProvider);

  return (
    <>
      <ResourceTable
        title="Identity providers"
        description="Use an identity provider (IdP) to manage your user identities outside of AWS, and give them permissions to use AWS resources in your account."
        info={<InfoLink topic="Identity providers" />}
        query={query}
        columnDefinitions={COLUMN_DEFINITIONS}
        getKey={({ arn }) => arn}
        getName={({ name }) => name}
        getSearchTexts={({ name, type }) => [name, PROVIDER_TYPE_LABELS[type]]}
        emptyTitle="No identity providers"
        emptyDescription="Add a SAML or OpenID Connect provider to trust identities from outside AWS."
        emptyAction={<Button onClick={openAdd}>Add provider</Button>}
        isSelectable
        renderActions={(selected) => (
          <SpaceBetween direction="horizontal" size="xs">
            <Button
              disabled={!selected}
              onClick={() => selected && setOpenModal({ kind: 'delete', provider: selected })}
            >
              Delete
            </Button>
            <Button variant="primary" onClick={openAdd}>
              Add provider
            </Button>
          </SpaceBetween>
        )}
      />
      {openModal?.kind === 'delete' && (
        <DeleteResourceModal
          resourceType="identity provider"
          name={openModal.provider.name}
          deletion={deletion}
          variables={openModal.provider.arn}
          onDismiss={() => setOpenModal(null)}
        >
          Roles that trust this provider can no longer be assumed with its identities.
        </DeleteResourceModal>
      )}
    </>
  );
}
