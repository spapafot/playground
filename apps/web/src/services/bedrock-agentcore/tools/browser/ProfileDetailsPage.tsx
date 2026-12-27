import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import ContentLayout from '@cloudscape-design/components/content-layout';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { isNotFound } from '../../../../api/client';
import { CopyableValue } from '../../../../components/CopyableValue';
import { LoadingState } from '../../../../components/LoadingState';
import { NotFoundState } from '../../../../components/NotFoundState';
import { ResourceErrorAlert } from '../../../../components/ResourceErrorAlert';
import { EMPTY_VALUE } from '../../../../config';
import { formatDateTime } from '../../../../utils/format';
import { ResourceTags } from '../../components/ResourceTags';
import { DeleteResourceModal } from '../components/DeleteResourceModal';
import { StatusCell } from '../components/StatusCell';
import { toolsPaths } from '../tools-paths';
import { useBrowserProfile, useDeleteBrowserProfile } from '../tools-queries';
import type { BrowserProfile } from '../tools-types';

function ProfileDetails({ profile }: { profile: BrowserProfile }) {
  return (
    <Container header={<Header variant="h2">Profile details</Header>}>
      <KeyValuePairs
        columns={3}
        items={[
          { label: 'Name', value: profile.name },
          { label: 'Profile ID', value: profile.id },
          {
            label: 'Profile ARN',
            value: <CopyableValue label="Profile ARN" value={profile.arn} />,
          },
          { label: 'Status', value: <StatusCell status={profile.status} /> },
          { label: 'Description', value: profile.description ?? EMPTY_VALUE },
          { label: 'Created', value: formatDateTime(profile.createdAt) },
          { label: 'Last updated', value: formatDateTime(profile.lastUpdatedAt) },
        ]}
      />
    </Container>
  );
}

/** Built without a capture: a profile and its tags. */
export function ProfileDetailsPage() {
  const { profileId = '' } = useParams();
  const navigate = useNavigate();
  const { data: profile, error, refetch } = useBrowserProfile(profileId);
  const deleteProfile = useDeleteBrowserProfile();
  const [isDeleting, setIsDeleting] = useState(false);

  if (isNotFound(error)) {
    return (
      <NotFoundState
        title="Profile not found"
        message={`Profile ${profileId} does not exist in the emulator.`}
        backHref={toolsPaths.browser('profiles')}
        backText="Go to Profiles"
      />
    );
  }

  function renderContent() {
    if (error) {
      return (
        <ResourceErrorAlert error={error} resourceLabel="profile" onRetry={() => void refetch()} />
      );
    }
    if (!profile) return <LoadingState text="Loading profile" />;
    return (
      <SpaceBetween size="l">
        <ProfileDetails profile={profile} />
        <ResourceTags arn={profile.arn} resourceType="profile" />
      </SpaceBetween>
    );
  }

  return (
    <ContentLayout
      header={
        <Header
          variant="h1"
          actions={
            <Button disabled={!profile} onClick={() => setIsDeleting(true)}>
              Delete
            </Button>
          }
        >
          {profile?.name ?? profileId}
        </Header>
      }
    >
      {renderContent()}
      {isDeleting && profile && (
        <DeleteResourceModal
          label="profile"
          title="Profile"
          name={profile.name}
          isDeleting={deleteProfile.isPending}
          deleteResource={() => deleteProfile.mutateAsync(profile.id)}
          onDismiss={() => setIsDeleting(false)}
          onDeleted={() => navigate(toolsPaths.browser('profiles'))}
        />
      )}
    </ContentLayout>
  );
}
