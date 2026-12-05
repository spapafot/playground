import Button from '@cloudscape-design/components/button';
import { useNavigate } from 'react-router-dom';

import { s3Paths } from '../s3-paths';

/** Flash action after a bucket is created: a shortcut to the new bucket. */
export function ViewBucketDetailsButton({ bucketName }: { bucketName: string }) {
  const navigate = useNavigate();
  return (
    <Button
      ariaLabel={`View details of ${bucketName}`}
      onClick={() => navigate(s3Paths.bucket(bucketName))}
    >
      View details
    </Button>
  );
}
