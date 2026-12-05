import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import ContentLayout from '@cloudscape-design/components/content-layout';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table from '@cloudscape-design/components/table';
import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { isNotFound } from '../../../../api/client';
import { InfoLink } from '../../../../components/InfoLink';
import { JsonBlock } from '../../../../components/JsonBlock';
import { LoadingState } from '../../../../components/LoadingState';
import { NotFoundState } from '../../../../components/NotFoundState';
import { ResourceErrorAlert } from '../../../../components/ResourceErrorAlert';
import { EMPTY_VALUE } from '../../../../config';
import { formatCognitoDateTime } from '../../cognito-format';
import { providersPaths } from '../providers-paths';
import { useIdentityProvider } from '../providers-queries';
import type { IdentityProviderDetail } from '../providers-types';
import { DeleteIdentityProviderModal } from './DeleteIdentityProviderModal';
import {
  METADATA_FILE_KEY,
  providerAttributeLabel,
  providerTypeLabel,
  toDetailItems,
} from './provider-options';

const COLUMNS = 3;

interface MappingRow {
  userPoolAttribute: string;
  providerAttribute: string;
}

function ProviderInformation({ provider }: { provider: IdentityProviderDetail }) {
  const details = toDetailItems(provider.providerType, provider.providerDetails);
  return (
    <Container
      header={
        <Header variant="h2" info={<InfoLink topic="Identity provider information" />}>
          Identity provider information
        </Header>
      }
    >
      <KeyValuePairs
        columns={COLUMNS}
        items={[
          { label: 'Identity provider', value: provider.providerName },
          { label: 'Identity provider type', value: providerTypeLabel(provider.providerType) },
          ...details.map((item) => ({ label: item.label, value: item.value || EMPTY_VALUE })),
          {
            label: 'Identifiers',
            value: provider.idpIdentifiers.length
              ? provider.idpIdentifiers.join(', ')
              : EMPTY_VALUE,
          },
          { label: 'Created time', value: formatCognitoDateTime(provider.creationDate) },
          { label: 'Last updated time', value: formatCognitoDateTime(provider.lastModifiedDate) },
        ]}
      />
    </Container>
  );
}

function MetadataDocument({ metadata }: { metadata: string }) {
  return (
    <Container header={<Header variant="h2">Metadata document</Header>}>
      <JsonBlock text={metadata} label="Metadata document" showCopyButton />
    </Container>
  );
}

function AttributeMappingTable({ provider }: { provider: IdentityProviderDetail }) {
  const rows: MappingRow[] = Object.entries(provider.attributeMapping).map(
    ([userPoolAttribute, providerAttribute]) => ({ userPoolAttribute, providerAttribute }),
  );
  return (
    <Table
      variant="container"
      items={rows}
      trackBy="userPoolAttribute"
      ariaLabels={{ tableLabel: 'Attribute mapping' }}
      columnDefinitions={[
        {
          id: 'userPoolAttribute',
          header: 'User pool attribute',
          cell: (row) => row.userPoolAttribute,
          isRowHeader: true,
        },
        {
          id: 'providerAttribute',
          header: providerAttributeLabel(provider.providerType),
          cell: (row) => row.providerAttribute,
        },
      ]}
      header={
        <Header
          variant="h2"
          counter={`(${rows.length})`}
          description="The user pool attributes Cognito fills from the provider's attributes when a user signs in."
        >
          Attribute mapping
        </Header>
      }
      empty={
        <Box textAlign="center" color="inherit">
          <b>No attribute mappings</b>
        </Box>
      }
    />
  );
}

/** The identity provider details page (built without a capture, from the spec's convention). */
export function IdentityProviderDetailPage() {
  const { poolId = '', providerName = '' } = useParams();
  const navigate = useNavigate();
  const provider = useIdentityProvider(poolId, providerName);
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
  const listPath = providersPaths.providers(poolId);

  if (isNotFound(provider.error)) {
    return (
      <NotFoundState
        title="Identity provider not found"
        message={`The identity provider ${providerName} does not exist in this user pool.`}
        backHref={listPath}
        backText="Go to Social and external providers"
      />
    );
  }

  const metadata = provider.data?.providerDetails[METADATA_FILE_KEY];
  return (
    <ContentLayout
      header={
        <Header
          variant="h1"
          info={<InfoLink topic="Identity provider details" />}
          actions={
            <SpaceBetween direction="horizontal" size="xs">
              <Button onClick={() => setIsDeleteModalOpen(true)}>Delete</Button>
              <Button
                variant="primary"
                disabled={!provider.data}
                onClick={() => navigate(providersPaths.editProvider(poolId, providerName))}
              >
                Edit
              </Button>
            </SpaceBetween>
          }
        >
          {providerName}
        </Header>
      }
    >
      <SpaceBetween size="l">
        {provider.error && (
          <ResourceErrorAlert
            error={provider.error}
            resourceLabel="identity provider"
            onRetry={() => void provider.refetch()}
          />
        )}
        {provider.isPending && <LoadingState text="Loading identity provider" />}
        {provider.data && <ProviderInformation provider={provider.data} />}
        {metadata !== undefined && <MetadataDocument metadata={metadata} />}
        {provider.data && <AttributeMappingTable provider={provider.data} />}
      </SpaceBetween>
      {isDeleteModalOpen && (
        <DeleteIdentityProviderModal
          poolId={poolId}
          providerName={providerName}
          onDismiss={() => setIsDeleteModalOpen(false)}
          onDeleted={() => navigate(listPath)}
        />
      )}
    </ContentLayout>
  );
}
