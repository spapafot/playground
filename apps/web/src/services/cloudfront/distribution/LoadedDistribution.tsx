import type { ReactNode } from 'react';
import { useParams } from 'react-router-dom';

import { isNotFound } from '../../../api/client';
import { freshData } from '../../../api/fresh-data';
import { LoadingState } from '../../../components/LoadingState';
import { NotFoundState } from '../../../components/NotFoundState';
import { OpenedForm } from '../../../components/OpenedForm';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { cloudFrontPaths } from '../cloudfront-paths';
import { useDistribution } from '../cloudfront-queries';
import type { DistributionDetail } from '../cloudfront-types';

interface LoadedDistributionProps {
  /**
   * For a form: waits for a fresh read, and then keeps the distribution as it was when the form
   * opened.
   */
  isForm?: boolean;
  children: (distribution: DistributionDetail) => ReactNode;
}

/** The distribution of the address, or what the page shows while there is none. */
export function LoadedDistribution({ isForm = false, children }: LoadedDistributionProps) {
  const { distributionId = '' } = useParams();
  const query = useDistribution(distributionId);
  const { error, refetch } = query;
  const distribution = isForm ? freshData(query) : query.data;

  if (isNotFound(error)) {
    return (
      <NotFoundState
        title="Distribution not found"
        message={`The distribution ${distributionId} does not exist.`}
        backHref={cloudFrontPaths.distributions}
        backText="View all distributions"
      />
    );
  }
  if (error && !distribution) {
    return (
      <ResourceErrorAlert
        error={error}
        resourceLabel="distribution"
        onRetry={() => void refetch()}
      />
    );
  }
  if (!distribution) return <LoadingState text="Loading distribution" />;
  if (!isForm) return children(distribution);
  return <OpenedForm openedWith={distribution}>{children}</OpenedForm>;
}

/** For a form whose part of the distribution is gone, for example an origin. */
export function PartNotFound({
  part,
  name,
  backHref,
}: {
  /** With a capital letter, for example "Origin". */
  part: string;
  name: string;
  backHref: string;
}) {
  return (
    <NotFoundState
      title={`${part} not found`}
      message={`The distribution has no ${part.toLowerCase()} ${name}.`}
      backHref={backHref}
      backText="Back to the distribution"
    />
  );
}
