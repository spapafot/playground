import ContentLayout from '@cloudscape-design/components/content-layout';
import Header from '@cloudscape-design/components/header';
import { useParams } from 'react-router-dom';

import { PolicyForm } from '../shared/PolicyForm';
import { ResourceFormGuard } from '../shared/ResourceFormGuard';
import { vectorBucketPaths } from './vector-buckets-paths';
import { usePutVectorBucketPolicy, useVectorBucket } from './vector-buckets-queries';

export function EditVectorBucketPolicyPage() {
  const { bucket: name = '' } = useParams();
  const query = useVectorBucket(name);
  const putPolicy = usePutVectorBucketPolicy(name);

  return (
    <ContentLayout header={<Header variant="h1">Edit vector bucket policy</Header>}>
      <ResourceFormGuard
        resourceType="vector bucket"
        resourceName={name}
        query={query}
        listPath={vectorBucketPaths.list}
        listText="View all vector buckets"
      >
        {(bucket) => (
          <PolicyForm
            title="Vector bucket policy"
            description="Add /index/* to the ARN to name the indexes of the bucket."
            arnLabel="Vector bucket ARN"
            arn={bucket.arn}
            policy={bucket.policy}
            mutation={putPolicy}
            returnPath={vectorBucketPaths.bucketTab(name, 'permissions')}
          />
        )}
      </ResourceFormGuard>
    </ContentLayout>
  );
}
