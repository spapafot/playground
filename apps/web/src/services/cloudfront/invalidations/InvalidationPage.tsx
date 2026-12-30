import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import ContentLayout from '@cloudscape-design/components/content-layout';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useNavigate, useParams } from 'react-router-dom';

import { isNotFound } from '../../../api/client';
import { LoadingState } from '../../../components/LoadingState';
import { NotFoundState } from '../../../components/NotFoundState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { formatDateTime } from '../../../utils/format';
import { cloudFrontPaths } from '../cloudfront-paths';
import { useInvalidation } from '../cloudfront-queries';
import { InvalidationStatus } from './InvalidationsTab';

export function InvalidationPage() {
  const { distributionId = '', invalidationId = '' } = useParams();
  const navigate = useNavigate();
  const { data: invalidation, error, refetch } = useInvalidation(distributionId, invalidationId);

  if (isNotFound(error)) {
    return (
      <NotFoundState
        title="Invalidation not found"
        message={`The distribution ${distributionId} has no invalidation ${invalidationId}.`}
        backHref={cloudFrontPaths.distribution(distributionId, 'invalidations')}
        backText="View all invalidations"
      />
    );
  }
  if (error && !invalidation) {
    return (
      <ResourceErrorAlert
        error={error}
        resourceLabel="invalidation"
        onRetry={() => void refetch()}
      />
    );
  }
  if (!invalidation) return <LoadingState text="Loading invalidation" />;
  return (
    <ContentLayout
      header={
        <Header
          variant="h1"
          actions={
            <Button
              onClick={() =>
                navigate(cloudFrontPaths.createInvalidation(distributionId, invalidationId))
              }
            >
              Copy to new
            </Button>
          }
        >
          {invalidation.id}
        </Header>
      }
    >
      <SpaceBetween size="l">
        <Container header={<Header variant="h2">Details</Header>}>
          <KeyValuePairs
            columns={2}
            items={[
              { label: 'Date created', value: formatDateTime(invalidation.createdAt) },
              { label: 'Status', value: <InvalidationStatus status={invalidation.status} /> },
            ]}
          />
        </Container>
        <Container header={<Header variant="h2">Object paths</Header>}>
          <SpaceBetween size="xxs">
            {invalidation.paths.map((path) => (
              <div key={path}>{path}</div>
            ))}
          </SpaceBetween>
        </Container>
      </SpaceBetween>
    </ContentLayout>
  );
}
