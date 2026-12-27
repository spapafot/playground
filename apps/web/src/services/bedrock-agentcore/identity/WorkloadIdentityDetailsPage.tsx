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
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { EMPTY_VALUE } from '../../../config';
import { formatDateTime } from '../../../utils/format';
import { ResourceTags } from '../components/ResourceTags';
import { ResourceNotFound } from '../identity-memory/components/ResourceNotFound';
import { EditWorkloadIdentityModal } from './EditWorkloadIdentityModal';
import { identityPaths } from './identity-paths';
import { useDeleteWorkloadIdentity, useWorkloadIdentity } from './identity-queries';
import type { WorkloadIdentity } from './identity-types';

function ReturnUrls({ urls }: { urls: readonly string[] }) {
  if (urls.length === 0) return EMPTY_VALUE;
  return urls.map((url) => <div key={url}>{url}</div>);
}

function IdentityDetails({ identity }: { identity: WorkloadIdentity }) {
  return (
    <Container header={<Header variant="h2">Workload identity details</Header>}>
      <KeyValuePairs
        columns={3}
        items={[
          { label: 'Name', value: identity.name },
          { label: 'ARN', value: <CopyableValue label="ARN" value={identity.arn} /> },
          {
            label: 'Allowed OAuth2 return URLs',
            value: <ReturnUrls urls={identity.allowedReturnUrls} />,
          },
          { label: 'Created date', value: formatDateTime(identity.createdAt) },
          { label: 'Last updated', value: formatDateTime(identity.updatedAt) },
        ]}
      />
    </Container>
  );
}

/** Built without a capture. */
export function WorkloadIdentityDetailsPage() {
  const { identityName = '' } = useParams();
  const navigate = useNavigate();
  const { data: identity, error, refetch } = useWorkloadIdentity(identityName);
  const deleteIdentity = useDeleteWorkloadIdentity();
  const [isEditing, setIsEditing] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);

  if (isNotFound(error)) {
    return (
      <ResourceNotFound
        resourceLabel="Workload identity"
        id={identityName}
        backHref={identityPaths.outboundAuth}
        backText="Go to Outbound Auth"
      />
    );
  }

  function renderContent() {
    if (error) {
      return (
        <ResourceErrorAlert
          error={error}
          resourceLabel="workload identity"
          onRetry={() => void refetch()}
        />
      );
    }
    if (!identity) return <LoadingState text="Loading workload identity" />;
    return (
      <SpaceBetween size="l">
        <IdentityDetails identity={identity} />
        <ResourceTags arn={identity.arn} resourceType="workload identity" />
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
              <Button disabled={!identity} onClick={() => setIsDeleting(true)}>
                Delete
              </Button>
              <Button disabled={!identity} onClick={() => setIsEditing(true)}>
                Edit
              </Button>
            </SpaceBetween>
          }
        >
          {identityName}
        </Header>
      }
    >
      {renderContent()}
      {isEditing && identity && (
        <EditWorkloadIdentityModal identity={identity} onDismiss={() => setIsEditing(false)} />
      )}
      {isDeleting && (
        <DeleteResourceModal
          resourceType="workload identity"
          name={identityName}
          deletion={deleteIdentity}
          variables={identityName}
          onDismiss={() => setIsDeleting(false)}
          onDeleted={() => navigate(identityPaths.outboundAuth)}
        />
      )}
    </ContentLayout>
  );
}
