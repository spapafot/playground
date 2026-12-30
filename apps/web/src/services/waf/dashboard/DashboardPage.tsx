import Alert from '@cloudscape-design/components/alert';
import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import Grid from '@cloudscape-design/components/grid';
import Header from '@cloudscape-design/components/header';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { type ReactNode, useEffect, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';

import { InfoLink } from '../../../components/InfoLink';
import { MetricChart, type MetricSeries } from '../../../components/MetricChart';
import {
  metricTimeWindow,
  type MetricTimeRangeId,
  type MetricTimeWindow,
} from '../../../components/metric-time-range';
import { MetricTimeRangeControl } from '../../../components/MetricTimeRangeControl';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { RouterLink } from '../../../components/RouterLink';
import { EMPTY_VALUE } from '../../../config';
import { useSplitPanel } from '../../../shell/split-panel';
import { cloudwatchPaths } from '../../cloudwatch/cloudwatch-paths';
import {
  parseWafKey,
  SAMPLED_REQUESTS_PARAM,
  wafKeyFromParams,
  wafKeyText,
  wafPaths,
} from '../waf-paths';
import { useTraffic, useWebAcls } from '../waf-queries';
import type { WafKey, WebAclDetail } from '../waf-types';
import { WebAclState } from '../web-acls/WebAclState';
import { SampledRequestsTable } from './SampledRequestsTable';
import { countRequests, toTotal, withZeros } from './traffic-series';
import './dashboard-page.css';

const DEFAULT_RANGE: MetricTimeRangeId = '3h';
const CHART_HEIGHT = 260;

const SUMMARY_COUNTS = [
  { label: 'Total', id: undefined },
  { label: 'Allowed', id: 'allowed' },
  { label: 'Blocked', id: 'blocked' },
  { label: 'CAPTCHA', id: 'captcha' },
  { label: 'Challenged', id: 'challenge' },
];

/** Changes to the dashboard of another web ACL. */
function WebAclSelect({ webAclKey }: { webAclKey: WafKey }) {
  const navigate = useNavigate();
  const { data = [], isPending } = useWebAcls();
  const value = wafKeyText(webAclKey);
  return (
    <div className="waf-dashboard-select">
      <Select
        ariaLabel="Protection pack (web ACL)"
        selectedOption={{ value, label: webAclKey.name }}
        options={data.map((webAcl) => ({ value: wafKeyText(webAcl), label: webAcl.name }))}
        statusType={isPending ? 'loading' : 'finished'}
        onChange={({ detail }) => {
          const key = parseWafKey(detail.selectedOption.value ?? null);
          if (key) navigate(wafPaths.dashboard(key));
        }}
      />
    </div>
  );
}

interface TrafficChartProps {
  title: string;
  description: string;
  series: readonly MetricSeries[];
  window: MetricTimeWindow;
  status: 'loading' | 'error' | 'finished';
}

function TrafficChart({ title, description, series, window, status }: TrafficChartProps) {
  return (
    <Container
      header={
        <Header
          variant="h2"
          description={
            <>
              {description} Times are in UTC.{' '}
              <RouterLink href={cloudwatchPaths.metrics}>View in CloudWatch</RouterLink>
            </>
          }
        >
          {title}
        </Header>
      }
    >
      <MetricChart
        series={series.map((metric) => withZeros(metric, window))}
        startTime={window.startTime}
        endTime={window.endTime}
        status={status}
        errorText="The message above says why there is no graph."
        ariaLabel={title}
        unit="Requests"
        height={CHART_HEIGHT}
      />
    </Container>
  );
}

function TrafficOverview({ webAclKey }: { webAclKey: WafKey }) {
  const [range, setRange] = useState(DEFAULT_RANGE);
  const { data, error, isPending, isFetching, refetch } = useTraffic(webAclKey, range);
  const actions = data?.actions ?? [];
  const status = data ? 'finished' : error && !isFetching ? 'error' : 'loading';
  const chart = { window: data?.window ?? metricTimeWindow(range), status } as const;

  return (
    <SpaceBetween size="l">
      <SpaceBetween direction="horizontal" size="xs">
        <WebAclSelect webAclKey={webAclKey} />
        <MetricTimeRangeControl value={range} onChange={setRange} />
      </SpaceBetween>
      {error && (
        <ResourceErrorAlert
          error={error}
          resourceLabel="the traffic"
          onRetry={() => void refetch()}
        />
      )}
      <Container
        header={
          <Header
            variant="h2"
            info={<InfoLink topic="Summary" />}
            description="Request counts for all traffic during the specified time range."
            actions={
              <Button
                iconName="refresh"
                ariaLabel="Refresh traffic"
                loading={isFetching && !isPending}
                onClick={() => void refetch()}
              />
            }
          >
            Summary
          </Header>
        }
      >
        <Grid gridDefinition={SUMMARY_COUNTS.map(() => ({ colspan: { default: 6, xs: 2 } }))}>
          {SUMMARY_COUNTS.map(({ label, id }) => (
            <div key={label}>
              <Box variant="awsui-key-label">{label}</Box>
              <Box variant="awsui-value-large">
                {data ? countRequests(actions, id).toLocaleString('en-US') : EMPTY_VALUE}
              </Box>
            </div>
          ))}
        </Grid>
      </Container>
      <TrafficChart
        {...chart}
        title="Action totals"
        description="Action totals for the specified time range."
        series={[...actions, toTotal(actions)]}
      />
      <TrafficChart
        {...chart}
        title="All rules"
        description="Metrics for all rules protecting your application."
        series={data?.rules ?? []}
      />
    </SpaceBetween>
  );
}

/** The samples in the lower part of the window. Links open it with the page. */
function useSampledRequestsPanel(content: ReactNode): void {
  const [query, setQuery] = useSearchParams();
  const isOpenInAddress = query.has(SAMPLED_REQUESTS_PARAM);
  const { setOpen } = useSplitPanel({
    header: 'Sampled requests',
    content,
    hidesPreferences: true,
    onClose: () =>
      setQuery((current) => {
        const next = new URLSearchParams(current);
        next.delete(SAMPLED_REQUESTS_PARAM);
        return next;
      }),
  });
  useEffect(() => {
    setOpen(isOpenInAddress);
    return () => setOpen(false);
  }, [isOpenInAddress, setOpen]);
}

function MetricsNotice({ webAcl }: { webAcl: WebAclDetail }) {
  if (webAcl.document.VisibilityConfig?.CloudWatchMetricsEnabled !== false) return null;
  return (
    <Alert type="info" header="CloudWatch metrics are turned off">
      This protection pack (web ACL) doesn&apos;t count its requests.{' '}
      <RouterLink href={wafPaths.logging(webAcl)}>Turn on CloudWatch metrics</RouterLink>
    </Alert>
  );
}

function Dashboard({ webAcl }: { webAcl: WebAclDetail }) {
  const navigate = useNavigate();
  useSampledRequestsPanel(<SampledRequestsTable webAclKey={webAcl} />);
  return (
    <SpaceBetween size="l">
      <Header
        variant="h1"
        actions={
          <Button onClick={() => navigate(wafPaths.webAcl(webAcl))}>
            Edit protection pack (web ACL)
          </Button>
        }
      >
        {webAcl.name}
      </Header>
      <MetricsNotice webAcl={webAcl} />
      <TrafficOverview webAclKey={webAcl} />
    </SpaceBetween>
  );
}

/** What WAF counted and sampled of the requests to the resources of a web ACL. */
export function DashboardPage() {
  const webAclKey = wafKeyFromParams(useParams());
  return (
    <WebAclState webAclKey={webAclKey}>{(webAcl) => <Dashboard webAcl={webAcl} />}</WebAclState>
  );
}
