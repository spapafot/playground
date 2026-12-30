import Alert from '@cloudscape-design/components/alert';
import Button from '@cloudscape-design/components/button';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { useCopyText } from '../../../components/use-copy-text';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { cloudFrontApi } from '../cloudfront-api';
import { useBucketAccess, useDistributionChange } from '../cloudfront-queries';

/**
 * For an origin that is a bucket with an origin access control: says when the policy of the bucket
 * doesn't let the distribution read it, with the policy to copy or to apply.
 */
export function BucketAccessAlert({
  distributionId,
  originId,
}: {
  distributionId: string;
  originId: string;
}) {
  const { notify } = useNotifications();
  const reportError = useReportError();
  const copyText = useCopyText();
  const { data: access, error } = useBucketAccess(distributionId, originId);
  const grant = useDistributionChange(() =>
    cloudFrontApi.grantBucketAccess(distributionId, originId),
  );

  if (error) {
    return (
      <Alert type="warning" header={`The bucket policy of the origin ${originId} can't be read`}>
        {error.message}
      </Alert>
    );
  }
  if (!access || access.isGranted) return null;
  const { bucketName, policy } = access;
  return (
    <Alert
      type="warning"
      header="The S3 bucket policy needs to be updated"
      action={
        <SpaceBetween direction="horizontal" size="xs">
          <Button iconName="copy" onClick={() => copyText('Policy', policy)}>
            Copy policy
          </Button>
          <Button
            loading={grant.isPending}
            onClick={() =>
              grant.mutate(undefined, {
                onSuccess: () =>
                  notify({
                    type: 'success',
                    content: `The policy of the bucket ${bucketName} was updated.`,
                  }),
                onError: (failure) => reportError(failure, 'Failed to update bucket policy'),
              })
            }
          >
            Update bucket policy
          </Button>
        </SpaceBetween>
      }
    >
      The policy of the bucket {bucketName} doesn&apos;t let this distribution read its objects, so
      requests for them get 403. The update adds one statement and keeps the others.
    </Alert>
  );
}
