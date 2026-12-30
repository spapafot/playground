import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import { useNavigate, useParams } from 'react-router-dom';

import { isNotFound } from '../../../api/client';
import { LoadingState } from '../../../components/LoadingState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { formatDateTime } from '../../../utils/format';
import { cloudFrontPaths } from '../cloudfront-paths';
import { useInvalidation } from '../cloudfront-queries';
import { InvalidationNotFound } from './InvalidationNotFound';
import { InvalidationStatus } from './InvalidationsTab';

export function InvalidationPage() {
  const { distributionId = '', invalidationId = '' } = useParams();
  const navigate = useNavigate();
  const { data: invalidation, error, refetch } = useInvalidation(distributionId, invalidationId);

  if (isNotFound(error)) {
    return <InvalidationNotFound distributionId={distributionId} invalidationId={invalidationId} />;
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
    <Container
      header={
        <Header
          variant="h2"
          // The page has no other heading, as in the console
          headingTagOverride="h1"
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
          Invalidation details
        </Header>
      }
    >
      <KeyValuePairs
        columns={2}
        items={[
          {
            type: 'group',
            items: [
              { label: 'Date created', value: formatDateTime(invalidation.createdAt) },
              { label: 'Status', value: <InvalidationStatus status={invalidation.status} /> },
            ],
          },
          {
            label: 'Object paths',
            value: invalidation.paths.map((path) => <div key={path}>{path}</div>),
          },
        ]}
      />
    </Container>
  );
}
