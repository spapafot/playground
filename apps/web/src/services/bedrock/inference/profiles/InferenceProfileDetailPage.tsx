import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import ContentLayout from '@cloudscape-design/components/content-layout';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table from '@cloudscape-design/components/table';
import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { CopyableValue } from '../../../../components/CopyableValue';
import { LoadingState } from '../../../../components/LoadingState';
import { ResourceErrorAlert } from '../../../../components/ResourceErrorAlert';
import { EMPTY_VALUE } from '../../../../config';
import { formatDateTime } from '../../../../utils/format';
import { ResourceNotFound } from '../components/ResourceNotFound';
import { ResourceTags } from '../../components/ResourceTags';
import { StatusCell } from '../../components/StatusCell';
import { useModelNames } from '../components/use-model-names';
import { formatProfileType, formatRegionName, resourceStatus } from '../inference-format';
import { inferencePaths } from '../inference-paths';
import {
  useInferenceProfile,
  useInferenceProfileTags,
  useSetInferenceProfileTags,
} from '../inference-queries';
import type { InferenceProfile } from '../inference-types';
import { DeleteInferenceProfilesModal } from './DeleteInferenceProfilesModal';
import { isMissingResource } from '../../bedrock-errors';

function ProfileDetails({ profile }: { profile: InferenceProfile }) {
  return (
    <Container header={<Header variant="h2">Inference profile details</Header>}>
      <KeyValuePairs
        columns={3}
        items={[
          { label: 'Name', value: profile.name },
          { label: 'Inference profile ID', value: profile.id },
          {
            label: 'Inference profile ARN',
            value: <CopyableValue label="Inference profile ARN" value={profile.arn} />,
          },
          { label: 'Status', value: <StatusCell status={resourceStatus(profile.status)} /> },
          { label: 'Type', value: formatProfileType(profile.type) },
          { label: 'Description', value: profile.description ?? EMPTY_VALUE },
          { label: 'Creation time', value: formatDateTime(profile.createdAt) },
          { label: 'Last updated', value: formatDateTime(profile.updatedAt) },
        ]}
      />
    </Container>
  );
}

function ProfileModels({ profile }: { profile: InferenceProfile }) {
  const names = useModelNames();
  return (
    <Table
      items={profile.models}
      trackBy="modelArn"
      variant="container"
      wrapLines
      header={<Header counter={`(${profile.models.length})`}>Models</Header>}
      columnDefinitions={[
        {
          id: 'model',
          header: 'Model',
          cell: (model) => names.modelName(model.modelId),
          isRowHeader: true,
        },
        { id: 'modelArn', header: 'Model ARN', cell: (model) => model.modelArn },
        { id: 'region', header: 'AWS Region', cell: (model) => formatRegionName(model.region) },
      ]}
    />
  );
}

function ProfileTags({ profileId }: { profileId: string }) {
  return (
    <ResourceTags
      query={useInferenceProfileTags(profileId, true)}
      mutation={useSetInferenceProfileTags(profileId)}
      resourceLabel="inference profile"
    />
  );
}

/** Built without a capture. System profiles have no tags and cannot be deleted. */
export function InferenceProfileDetailPage() {
  const { profileId = '' } = useParams();
  const navigate = useNavigate();
  const { data: profile, error, isPending, refetch } = useInferenceProfile(profileId);
  const [isDeleting, setIsDeleting] = useState(false);
  const isApplication = profile?.type === 'APPLICATION';

  if (isMissingResource(error)) {
    return (
      <ResourceNotFound
        resourceLabel="Inference profile"
        id={profileId}
        backHref={inferencePaths.profiles()}
        backText="Go to Inference profiles"
      />
    );
  }

  function renderContent() {
    if (error) {
      return (
        <ResourceErrorAlert
          error={error}
          resourceLabel="inference profile"
          onRetry={() => void refetch()}
        />
      );
    }
    if (isPending || !profile) return <LoadingState text="Loading inference profile" />;
    return (
      <SpaceBetween size="l">
        <ProfileDetails profile={profile} />
        <ProfileModels profile={profile} />
        {isApplication && <ProfileTags profileId={profile.id} />}
      </SpaceBetween>
    );
  }

  return (
    <ContentLayout
      header={
        <Header
          variant="h1"
          actions={isApplication && <Button onClick={() => setIsDeleting(true)}>Delete</Button>}
        >
          {profile?.name ?? profileId}
        </Header>
      }
    >
      {renderContent()}
      {isDeleting && profile && (
        <DeleteInferenceProfilesModal
          profiles={[profile]}
          onDismiss={() => setIsDeleting(false)}
          onDeleted={() => navigate(inferencePaths.profiles('application'))}
        />
      )}
    </ContentLayout>
  );
}
