import Header from '@cloudscape-design/components/header';
import Table from '@cloudscape-design/components/table';

import { EmptyState } from '../../../components/EmptyState';
import { RouterLink } from '../../../components/RouterLink';
import { behaviorLabel, orEmpty } from '../cloudfront-format';
import { cloudFrontPaths } from '../cloudfront-paths';
import type { BehaviorUse } from '../cloudfront-types';

interface UsingDistributionsProps {
  title: string;
  emptyDescription: string;
  uses: readonly BehaviorUse[];
}

/** The distributions whose behaviors use a policy or a key group. */
export function UsingDistributions({ title, emptyDescription, uses }: UsingDistributionsProps) {
  return (
    <Table
      header={
        <Header variant="h2" counter={`(${uses.length})`}>
          {title}
        </Header>
      }
      items={uses}
      trackBy="distributionId"
      wrapLines
      columnDefinitions={[
        {
          id: 'distribution',
          header: 'Distribution',
          cell: ({ distributionId }) => (
            <RouterLink href={cloudFrontPaths.distribution(distributionId, 'behaviors')}>
              {distributionId}
            </RouterLink>
          ),
        },
        {
          id: 'description',
          header: 'Description',
          cell: ({ description }) => orEmpty(description),
        },
        {
          id: 'behaviors',
          header: 'Behaviors',
          cell: ({ pathPatterns }) => pathPatterns.map(behaviorLabel).join(', '),
        },
      ]}
      empty={<EmptyState title="No distributions" description={emptyDescription} />}
    />
  );
}
