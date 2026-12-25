import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import ContentLayout from '@cloudscape-design/components/content-layout';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { isNotFound } from '../../../../api/client';
import { CopyableValue } from '../../../../components/CopyableValue';
import { LoadingState } from '../../../../components/LoadingState';
import { NotFoundState } from '../../../../components/NotFoundState';
import { ResourceErrorAlert } from '../../../../components/ResourceErrorAlert';
import { EMPTY_VALUE } from '../../../../config';
import { formatCognitoDateTime } from '../../cognito-format';
import { IDENTITY_POOL_TABS, identityPoolsPaths } from '../identity-pools-paths';
import { useIdentity } from '../identity-pools-queries';
import { DeleteIdentitiesModal } from './DeleteIdentitiesModal';

const DETAIL_COLUMNS = 3;

/** Built without a capture. */
export function IdentityPage() {
  const { identityPoolId = '', identityId = '' } = useParams();
  const navigate = useNavigate();
  const { data: identity, error, refetch } = useIdentity(identityPoolId, identityId);
  const [isDeleting, setIsDeleting] = useState(false);
  const browserPath = identityPoolsPaths.pool(identityPoolId, IDENTITY_POOL_TABS.identityBrowser);

  if (isNotFound(error)) {
    return (
      <NotFoundState
        title="Identity not found"
        message={`The identity ${identityId} does not exist.`}
        backHref={browserPath}
        backText="Go to the identity browser"
      />
    );
  }
  if (error) {
    return (
      <ResourceErrorAlert error={error} resourceLabel="identity" onRetry={() => void refetch()} />
    );
  }
  if (!identity) return <LoadingState text="Loading identity" />;
  return (
    <ContentLayout
      header={
        <Header
          variant="h1"
          actions={<Button onClick={() => setIsDeleting(true)}>Delete identity</Button>}
        >
          {identity.id}
        </Header>
      }
    >
      <Container header={<Header variant="h2">Identity details</Header>}>
        <KeyValuePairs
          columns={DETAIL_COLUMNS}
          items={[
            {
              label: 'Identity ID',
              value: <CopyableValue label="Identity ID" value={identity.id} />,
            },
            { label: 'Linked logins', value: identity.logins.join(', ') || 'Guest' },
            {
              label: 'Developer user identifiers',
              value: identity.developerUserIdentifiers.join(', ') || EMPTY_VALUE,
            },
            { label: 'Created time', value: formatCognitoDateTime(identity.creationDate) },
            { label: 'Last updated time', value: formatCognitoDateTime(identity.lastModifiedDate) },
          ]}
        />
      </Container>
      {isDeleting && (
        <DeleteIdentitiesModal
          poolId={identityPoolId}
          identityIds={[identity.id]}
          onDismiss={() => setIsDeleting(false)}
          onDeleted={() => navigate(browserPath)}
        />
      )}
    </ContentLayout>
  );
}
