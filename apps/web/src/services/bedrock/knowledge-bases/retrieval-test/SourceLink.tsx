import { RouterLink } from '../../../../components/RouterLink';
import { EMPTY_VALUE } from '../../../../config';
import { s3Paths } from '../../../s3/s3-paths';
import { s3ObjectOf } from './exchange';

/** The S3 object as a link to its page, any other source as text. */
export function SourceLink({ source }: { source: string | null }) {
  const object = s3ObjectOf(source);
  if (!object) return <>{source ?? EMPTY_VALUE}</>;
  return (
    <RouterLink href={s3Paths.object(object.bucketName, { key: object.key })}>{source}</RouterLink>
  );
}
