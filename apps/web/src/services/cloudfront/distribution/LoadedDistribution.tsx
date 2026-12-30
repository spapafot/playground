import type { ReactNode } from 'react';
import { useParams } from 'react-router-dom';

import { NotFoundState } from '../../../components/NotFoundState';
import { cloudFrontPaths } from '../cloudfront-paths';
import { useDistribution } from '../cloudfront-queries';
import type { DistributionDetail } from '../cloudfront-types';
import { LoadedResource } from '../forms/LoadedResource';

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
  return (
    <LoadedResource
      query={useDistribution(distributionId)}
      label="distribution"
      id={distributionId}
      backHref={cloudFrontPaths.distributions}
      backText="View all distributions"
      isForm={isForm}
    >
      {children}
    </LoadedResource>
  );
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
