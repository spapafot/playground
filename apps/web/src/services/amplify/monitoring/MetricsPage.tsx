import { Button, Card, Heading, Text } from '@aws-amplify/ui-react';
import { useState } from 'react';

import { MetricChart, type MetricSeries } from '../../../components/MetricChart';
import { MetricTimeRangeControl } from '../../../components/MetricTimeRangeControl';
import { metricTimeWindow, type MetricTimeRangeId } from '../../../components/metric-time-range';
import { AMPLIFY_DOCS } from '../hosting/amplify-docs';
import { AppPage, type AppPageContentProps } from '../hosting/AppPage';
import { ErrorState, ExternalLink, HEADING_FONT_SIZE, Icon, PageHeading } from '../ui';
import { useAppMetrics } from './monitoring-queries';

/** The console's dashboard opens on 3 hours. */
const DEFAULT_RANGE: MetricTimeRangeId = '3h';

interface ChartSpec {
  title: string;
  seriesIds: readonly string[];
  unit?: string;
}

/** The dashboard's widgets, with the API's series ids (labels are the metric names). */
const CHARTS: readonly ChartSpec[] = [
  { title: 'Requests (sum)', seriesIds: ['requests'] },
  { title: 'Data transfer (sum)', seriesIds: ['bytesDownloaded', 'bytesUploaded'], unit: 'Bytes' },
  { title: '4xx errors (sum)', seriesIds: ['errors4xx'] },
  { title: '5xx errors (sum)', seriesIds: ['errors5xx'] },
  { title: 'Time to first byte (average)', seriesIds: ['latency'], unit: 'Milliseconds' },
];

const DEFINITIONS: readonly { name: string; text: string }[] = [
  { name: 'Requests', text: 'The total number of viewer requests received by your app.' },
  {
    name: 'Data transfer',
    text: 'The bytes downloaded from and uploaded to your app by viewers.',
  },
  { name: '4xx errors', text: 'The number of requests that returned an HTTP 4xx status code.' },
  { name: '5xx errors', text: 'The number of requests that returned an HTTP 5xx status code.' },
  {
    name: 'Time to first byte',
    text: 'The average time from receiving a request to returning the first byte of the response.',
  },
];

function seriesFor(metrics: readonly MetricSeries[], ids: readonly string[]): MetricSeries[] {
  return ids.flatMap((id) => metrics.filter((series) => series.id === id));
}

/** Metrics (capture 31): the app's AWS/AmplifyHosting metrics in five charts. */
export function MetricsPage() {
  return <AppPage crumbs={[{ text: 'Monitoring: Metrics' }]} content={Metrics} />;
}

function Metrics({ app }: AppPageContentProps) {
  const appId = app.appId;
  const [range, setRange] = useState<MetricTimeRangeId>(DEFAULT_RANGE);
  const metrics = useAppMetrics(appId, range);
  const timeWindow = metrics.data?.window ?? metricTimeWindow(range);

  return (
    <div className="pg-amh-stack">
      <PageHeading
        title="Metrics"
        description={
          <>
            Amplify integrates with Amazon CloudWatch, providing metrics for monitoring traffic,
            errors, data transfer, and latency of your app.{' '}
            <ExternalLink href={AMPLIFY_DOCS.metrics}>Learn more</ExternalLink>
          </>
        }
      />
      <div className="pg-amh-sections">
        <Card variation="elevated" className="pg-amh-definitions-card">
          <details className="pg-amh-details">
            <summary>
              <Heading level={2} fontSize={HEADING_FONT_SIZE[2]}>
                Metrics definitions
              </Heading>
            </summary>
            <dl className="pg-amh-definitions">
              {DEFINITIONS.map((definition) => (
                <div key={definition.name}>
                  <dt>{definition.name}</dt>
                  <dd>{definition.text}</dd>
                </div>
              ))}
            </dl>
          </details>
        </Card>
        <div className="pg-amh-stack pg-amh-stack--medium">
          <div className="pg-amh-toolbar pg-amh-metrics-toolbar">
            <MetricTimeRangeControl value={range} onChange={setRange} />
            <Text variation="secondary">UTC timezone</Text>
            <Button
              aria-label="Refresh"
              isLoading={metrics.isFetching}
              onClick={() => void metrics.refetch()}
            >
              <Icon name="refresh-cw" size={16} />
            </Button>
          </div>
          {metrics.isError ? (
            <ErrorState
              heading="Failed to load metrics"
              error={metrics.error}
              onRetry={() => void metrics.refetch()}
            />
          ) : (
            <div className="pg-amh-charts">
              {CHARTS.map((chart) => (
                <section key={chart.title} className="pg-amh-chart" aria-label={chart.title}>
                  <Heading level={3} fontSize={HEADING_FONT_SIZE[3]}>
                    {chart.title}
                  </Heading>
                  <MetricChart
                    series={seriesFor(metrics.data?.metrics ?? [], chart.seriesIds)}
                    startTime={timeWindow.startTime}
                    endTime={timeWindow.endTime}
                    status={metrics.isPending ? 'loading' : 'finished'}
                    ariaLabel={`${chart.title} graph`}
                    unit={chart.unit}
                  />
                </section>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
