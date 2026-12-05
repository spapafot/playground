import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import { InfoLink } from '../../../components/InfoLink';
import { MetricChart } from '../../../components/MetricChart';
import { MetricTimeRangeControl } from '../../../components/MetricTimeRangeControl';
import { metricTimeWindow, type MetricTimeRangeId } from '../../../components/metric-time-range';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { usePullCounts } from '../ecr-queries';

/** The console's dashboard opens on 3 hours. */
const DEFAULT_RANGE: MetricTimeRangeId = '3h';

/** "Pull counts": the AWS/ECR RepositoryPullCount metric the emulator publishes on each pull. */
export function PullCountsContainer({ repositoryName }: { repositoryName: string }) {
  const [range, setRange] = useState<MetricTimeRangeId>(DEFAULT_RANGE);
  const { data, error, isPending, isFetching, refetch } = usePullCounts(repositoryName, range);
  // Until the first answer arrives, the axis shows the window the query is reading
  const timeWindow = data?.window ?? metricTimeWindow(range);
  const title = `${repositoryName} pull counts`;

  return (
    <Container
      header={
        <Header
          variant="h2"
          info={<InfoLink topic="Repository pull counts" />}
          actions={
            <SpaceBetween direction="horizontal" size="xs" alignItems="center">
              <MetricTimeRangeControl value={range} onChange={setRange} />
              <Button
                iconName="refresh"
                ariaLabel="Refresh pull counts"
                loading={isFetching && !isPending}
                onClick={() => void refetch()}
              />
            </SpaceBetween>
          }
        >
          Pull counts
        </Header>
      }
    >
      {error ? (
        <ResourceErrorAlert
          error={error}
          resourceLabel="pull counts"
          onRetry={() => void refetch()}
        />
      ) : (
        <section aria-label={title}>
          <Header variant="h3">{title}</Header>
          <MetricChart
            series={data?.metrics ?? []}
            startTime={timeWindow.startTime}
            endTime={timeWindow.endTime}
            status={isPending ? 'loading' : 'finished'}
            ariaLabel={`${title} graph`}
            unit="Count"
          />
        </section>
      )}
    </Container>
  );
}
