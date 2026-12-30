import { NotFoundState } from '../../../components/NotFoundState';
import { cloudFrontPaths } from '../cloudfront-paths';

interface InvalidationNotFoundProps {
  distributionId: string;
  invalidationId: string;
}

export function InvalidationNotFound({
  distributionId,
  invalidationId,
}: InvalidationNotFoundProps) {
  return (
    <NotFoundState
      title="Invalidation not found"
      message={`The distribution ${distributionId} has no invalidation ${invalidationId}.`}
      backHref={cloudFrontPaths.distribution(distributionId, 'invalidations')}
      backText="View all invalidations"
    />
  );
}
