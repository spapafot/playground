import ContentLayout from '@cloudscape-design/components/content-layout';
import Header from '@cloudscape-design/components/header';
import { useParams } from 'react-router-dom';

import { InfoLink } from '../../../components/InfoLink';
import { TAB_PARAM } from '../s3-paths';
import { PolicyForm } from '../shared/PolicyForm';
import { ResourceGuard } from '../shared/ResourceGuard';
import { directoryBucketPaths } from './directory-buckets-paths';
import { useDirectoryBucket, usePutDirectoryBucketPolicy } from './directory-buckets-queries';

export function EditDirectoryBucketPolicyPage() {
  const { bucket: name = '' } = useParams();
  const query = useDirectoryBucket(name);
  const putPolicy = usePutDirectoryBucketPolicy(name);

  return (
    <ContentLayout
      header={
        <Header variant="h1" info={<InfoLink topic="Edit bucket policy" />}>
          Edit bucket policy
        </Header>
      }
    >
      <ResourceGuard
        resourceType="bucket"
        resourceName={name}
        query={query}
        listPath={directoryBucketPaths.list}
        listText="View all directory buckets"
      >
        {(bucket) => (
          <PolicyForm
            title="Bucket policy"
            description={
              'The emulator refuses the ARN of a directory bucket in "Resource". Use "*" there.'
            }
            arnLabel="Bucket ARN"
            arn={bucket.arn}
            policy={bucket.policy}
            mutation={putPolicy}
            returnPath={`${directoryBucketPaths.detail(name)}?${TAB_PARAM}=permissions`}
          />
        )}
      </ResourceGuard>
    </ContentLayout>
  );
}
