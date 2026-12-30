import Alert from '@cloudscape-design/components/alert';
import Button from '@cloudscape-design/components/button';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { RouterLink } from '../../../components/RouterLink';
import { useCopyText } from '../../../components/use-copy-text';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { s3Paths } from '../../s3/s3-paths';
import { cloudFrontApi } from '../cloudfront-api';
import { cloudFrontPaths } from '../cloudfront-paths';
import { useAccessControls, useBucketAccess, useDistributionChange } from '../cloudfront-queries';
import type { BucketAccess, Origin } from '../cloudfront-types';

const HEADERS = {
  missing: 'The S3 bucket policy needs to be updated',
  denied: 'The S3 bucket policy denies access',
  unclear: 'The S3 bucket policy may not give access to every object',
};

function Explanation({ bucketName, access, canGrant }: BucketAccess) {
  const bucket = (
    <RouterLink href={s3Paths.bucketTab(bucketName, 'permissions')}>{bucketName}</RouterLink>
  );
  if (access === 'denied') {
    return (
      <>
        A statement in the policy of the bucket {bucket} denies this distribution its objects, so
        requests for them get 403. Change that statement in the permissions of the bucket.
      </>
    );
  }
  if (access === 'unclear') {
    return (
      <>
        Playground can&apos;t tell from the policy of the bucket {bucket} whether this distribution
        can read every object. A request for one that it can&apos;t read gets 403.
        {canGrant && ' The update adds a statement for all objects and keeps the others.'}
      </>
    );
  }
  return (
    <>
      The policy of the bucket {bucket} doesn&apos;t let this distribution read its objects, so
      requests for them get 403. The update adds one statement and keeps the others.
    </>
  );
}

/**
 * For an origin that is a bucket with an origin access control: says when the policy of the bucket
 * doesn't let the distribution read it, or perhaps not, with the policy to copy or to apply. No
 * policy for the distribution helps when the control never signs, because S3 can't tell then who asks.
 */
export function BucketAccessAlert({
  distributionId,
  origin: { id: originId, originAccessControlId },
}: {
  distributionId: string;
  origin: Origin;
}) {
  const { notify } = useNotifications();
  const reportError = useReportError();
  const copyText = useCopyText();
  const { data: bucketAccess, error } = useBucketAccess(distributionId, originId);
  const { data: accessControls } = useAccessControls();
  const grant = useDistributionChange(() =>
    cloudFrontApi.grantBucketAccess(distributionId, originId),
  );

  const control = accessControls?.find(({ id }) => id === originAccessControlId);
  if (control?.signingBehavior === 'never') {
    return (
      <Alert type="warning" header="The origin access control doesn't sign requests">
        The origin {originId} has the origin access control{' '}
        <RouterLink href={cloudFrontPaths.accessControl(control.id)}>{control.name}</RouterLink>,
        which never signs requests, so it can&apos;t open a private bucket. Requests for objects
        that aren&apos;t public get 403. Change its signing behavior, or choose another one.
      </Alert>
    );
  }
  if (error) {
    return (
      <Alert type="warning" header={`The bucket policy of the origin ${originId} can't be read`}>
        {error.message}
      </Alert>
    );
  }
  if (!bucketAccess || bucketAccess.access === 'granted') return null;
  const { bucketName, policy, access, canGrant } = bucketAccess;
  return (
    <Alert
      type={access === 'unclear' ? 'info' : 'warning'}
      header={HEADERS[access]}
      action={
        canGrant && (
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
        )
      }
    >
      <Explanation {...bucketAccess} />
    </Alert>
  );
}
