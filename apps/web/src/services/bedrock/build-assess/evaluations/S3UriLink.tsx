import { RouterLink } from '../../../../components/RouterLink';
import { s3Paths } from '../../../s3/s3-paths';

const S3_URI_PARTS = /^s3:\/\/([^/]+)\/?(.*)$/;

/** Opens the folder of "s3://bucket/folder/", or the object when the URI does not end in "/". */
export function S3UriLink({ uri }: { uri: string }) {
  const [, bucketName, key = ''] = S3_URI_PARTS.exec(uri) ?? [];
  if (!bucketName) return <>{uri}</>;
  const href =
    key === '' || key.endsWith('/')
      ? s3Paths.folder(bucketName, key)
      : s3Paths.object(bucketName, { key });
  return <RouterLink href={href}>{uri}</RouterLink>;
}
