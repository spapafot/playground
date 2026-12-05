import Button from '@cloudscape-design/components/button';
import SpaceBetween from '@cloudscape-design/components/space-between';

import type { Bucket } from '../../../api/types';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { LoadingState } from '../../../components/LoadingState';
import { useBucketPermissions } from '../s3-queries';
import { JsonDocumentSection } from './JsonDocumentSection';
import { ObjectOwnershipSection } from './ObjectOwnershipSection';
import { PublicAccessSection } from './PublicAccessSection';

const POLICY_DESCRIPTION =
  'The bucket policy, written in JSON, provides access to the objects stored in the bucket. ' +
  "Bucket policies don't apply to objects owned by other accounts.";
const CORS_DESCRIPTION =
  'The CORS configuration, written in JSON, defines a way for client web applications that are ' +
  'loaded in one domain to interact with resources in a different domain.';

export function BucketPermissionsTab({ bucket }: { bucket: Bucket }) {
  const { data: permissions, error, isPending, refetch } = useBucketPermissions(bucket.name);

  if (isPending) {
    return <LoadingState text="Loading permissions" />;
  }
  if (error) {
    return (
      <ResourceErrorAlert
        error={error}
        resourceLabel="bucket permissions"
        onRetry={() => void refetch()}
      />
    );
  }
  return (
    <SpaceBetween size="l">
      <PublicAccessSection section={permissions.publicAccessBlock} />
      <JsonDocumentSection
        title="Bucket policy"
        description={POLICY_DESCRIPTION}
        placeholder="No policy to display."
        section={permissions.policy}
        actions={
          <SpaceBetween direction="horizontal" size="xs">
            <Button disabled>Edit</Button>
            <Button disabled>Delete</Button>
          </SpaceBetween>
        }
      />
      <ObjectOwnershipSection section={permissions.ownership} />
      <JsonDocumentSection
        title="Cross-origin resource sharing (CORS)"
        description={CORS_DESCRIPTION}
        placeholder="No configurations to display"
        section={permissions.cors}
        actions={<Button disabled>Edit</Button>}
      />
    </SpaceBetween>
  );
}
