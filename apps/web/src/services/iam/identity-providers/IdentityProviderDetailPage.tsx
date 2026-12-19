import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import ContentLayout from '@cloudscape-design/components/content-layout';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { isNotFound } from '../../../api/client';
import { CopyableValue } from '../../../components/CopyableValue';
import { DeleteResourceModal } from '../../../components/DeleteResourceModal';
import { LoadingState } from '../../../components/LoadingState';
import { NotFoundState } from '../../../components/NotFoundState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { IamTagsTab } from '../components/IamTagsTab';
import { formatIamDate } from '../iam-format';
import { iamPaths } from '../iam-paths';
import type { IdentityProviderDetail } from './identity-providers-api';
import {
  useDeleteIdentityProvider,
  useIdentityProvider,
  useSetIdentityProviderTags,
} from './identity-providers-queries';
import { PROVIDER_TYPE_LABELS } from './identity-provider-model';
import { OidcProviderSections } from './OidcProviderSections';
import { SamlProviderSections } from './SamlProviderSections';

function ProviderPage({ provider }: { provider: IdentityProviderDetail }) {
  const navigate = useNavigate();
  const deletion = useDeleteIdentityProvider();
  const saveTags = useSetIdentityProviderTags(provider.arn);
  const [isDeleting, setIsDeleting] = useState(false);

  return (
    <ContentLayout
      header={
        <Header variant="h1" actions={<Button onClick={() => setIsDeleting(true)}>Delete</Button>}>
          {provider.name}
        </Header>
      }
    >
      <SpaceBetween size="l">
        <Container header={<Header variant="h2">Summary</Header>}>
          <KeyValuePairs
            columns={3}
            items={[
              {
                label: 'Provider',
                value: provider.type === 'OIDC' ? provider.url : provider.name,
              },
              { label: 'Provider type', value: PROVIDER_TYPE_LABELS[provider.type] },
              { label: 'Creation time', value: formatIamDate(provider.createDate) },
              { label: 'ARN', value: <CopyableValue label="ARN" value={provider.arn} /> },
            ]}
          />
        </Container>
        {provider.type === 'SAML' ? (
          <SamlProviderSections provider={provider} />
        ) : (
          <OidcProviderSections provider={provider} />
        )}
        <IamTagsTab tags={provider.tags} saveTags={saveTags} />
      </SpaceBetween>
      {isDeleting && (
        <DeleteResourceModal
          resourceType="Identity provider"
          name={provider.name}
          deletion={deletion}
          variables={provider.arn}
          onDismiss={() => setIsDeleting(false)}
          onDeleted={() => navigate(iamPaths.identityProviders)}
        >
          Roles that trust this provider can no longer be assumed with its identities.
        </DeleteResourceModal>
      )}
    </ContentLayout>
  );
}

/** Built without a capture. */
export function IdentityProviderDetailPage() {
  const { arn = '' } = useParams();
  const { data: provider, error, isPending, refetch } = useIdentityProvider(arn);
  if (isNotFound(error)) {
    return (
      <NotFoundState
        title="Identity provider not found"
        message={`The identity provider ${arn} does not exist.`}
        backHref={iamPaths.identityProviders}
        backText="Go to Identity providers"
      />
    );
  }
  if (error) {
    return (
      <ResourceErrorAlert
        error={error}
        resourceLabel="identity provider"
        onRetry={() => void refetch()}
      />
    );
  }
  if (isPending) return <LoadingState text="Loading identity provider" />;
  return <ProviderPage provider={provider} />;
}
