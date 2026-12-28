import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import ColumnLayout from '@cloudscape-design/components/column-layout';
import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import Link from '@cloudscape-design/components/link';
import SpaceBetween from '@cloudscape-design/components/space-between';
import StatusIndicator from '@cloudscape-design/components/status-indicator';
import { useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';

import { InfoLink } from '../../../components/InfoLink';
import { LoadingState } from '../../../components/LoadingState';
import type { MetricTimeRangeId } from '../../../components/metric-time-range';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { RouterLink } from '../../../components/RouterLink';
import { ALARM_STATE_DISPLAY, ALARM_STATES } from '../alarms/alarm-format';
import { useAlarms } from '../alarms/alarms-queries';
import type { AlarmSummary } from '../alarms/alarms-types';
import { cloudwatchPaths, externalPaths } from '../cloudwatch-paths';
import { CreateDashboardModal } from '../dashboards/CreateDashboardModal';
import { parseDashboardBody } from '../dashboards/dashboard-body';
import { DashboardGrid } from '../dashboards/DashboardGrid';
import { ActionLink } from '../../../components/ActionLink';
import { useDashboard, useDashboards } from '../dashboards/dashboards-queries';
import { GraphTimeRangeControl } from '../time-range/GraphTimeRangeControl';
import { relativeRange, type GraphTimeRange } from '../time-range/graph-time-range';

/** CloudWatch shows the dashboard of this name on its Overview. */
export const DEFAULT_DASHBOARD_NAME = 'CloudWatch-Default';
const OVERVIEW_RANGES: readonly MetricTimeRangeId[] = ['1h', '3h', '12h', '1d', '1w'];
const DEFAULT_RANGE = relativeRange('3h');
const GETTING_STARTED_URL =
  'https://docs.aws.amazon.com/AmazonCloudWatch/latest/monitoring/GettingStarted.html';

interface GetStartedCard {
  text: ReactNode;
  action: string;
  onClick: () => void;
}

/** Capture 01: a heading with the guide link, then one card per first step, centred. */
function GetStarted({ cards }: { cards: GetStartedCard[] }) {
  return (
    <SpaceBetween size="m">
      <div>
        <SpaceBetween direction="horizontal" size="xs" alignItems="center">
          <Box variant="h2">Get started with CloudWatch</Box>
          <Link href={GETTING_STARTED_URL} external>
            View getting started page
          </Link>
        </SpaceBetween>
        <Box variant="p">
          {
            "You don't have any alarms, metrics or default dashboard. Once you set them up they will be displayed here."
          }
        </Box>
      </div>
      <ColumnLayout columns={4}>
        {cards.map((card) => (
          <Container key={card.action} fitHeight>
            <Box textAlign="center">
              <SpaceBetween size="s">
                <Box variant="p">{card.text}</Box>
                <ActionLink onClick={card.onClick}>{card.action}</ActionLink>
              </SpaceBetween>
            </Box>
          </Container>
        ))}
      </ColumnLayout>
    </SpaceBetween>
  );
}

/** Built without a capture: the counts per state, then the alarms that are in ALARM. */
function AlarmSummaryContainer({ alarms }: { alarms: AlarmSummary[] }) {
  const inAlarm = alarms.filter((alarm) => alarm.state === 'ALARM');
  return (
    <Container
      header={
        <Header
          variant="h2"
          counter={`(${alarms.length})`}
          actions={<RouterLink href={cloudwatchPaths.alarms}>View all alarms</RouterLink>}
        >
          Alarm summary
        </Header>
      }
    >
      <SpaceBetween size="l">
        <ColumnLayout columns={3} variant="text-grid">
          {ALARM_STATES.map((state) => {
            const display = ALARM_STATE_DISPLAY[state];
            const count = alarms.filter((alarm) => alarm.state === state).length;
            return (
              <div key={state}>
                <Box variant="awsui-key-label">
                  <StatusIndicator type={display.statusType}>{display.label}</StatusIndicator>
                </Box>
                <Box variant="awsui-value-large">
                  <RouterLink
                    href={cloudwatchPaths.alarmsInState(state)}
                    ariaLabel={`${display.label}: ${count} alarms`}
                  >
                    {String(count)}
                  </RouterLink>
                </Box>
              </div>
            );
          })}
        </ColumnLayout>
        {inAlarm.length > 0 && (
          <SpaceBetween size="xxs">
            <Box variant="h3">Alarms in alarm</Box>
            {inAlarm.map((alarm) => (
              <RouterLink key={alarm.name} href={cloudwatchPaths.alarm(alarm.name)}>
                {alarm.name}
              </RouterLink>
            ))}
          </SpaceBetween>
        )}
      </SpaceBetween>
    </Container>
  );
}

function DefaultDashboard({ range }: { range: GraphTimeRange }) {
  const dashboardQuery = useDashboard(DEFAULT_DASHBOARD_NAME);
  if (dashboardQuery.isPending) {
    return <LoadingState text="Loading dashboard" />;
  }
  if (dashboardQuery.error) {
    return (
      <ResourceErrorAlert
        error={dashboardQuery.error}
        resourceLabel="dashboard"
        onRetry={() => void dashboardQuery.refetch()}
      />
    );
  }
  const parsed = parseDashboardBody(dashboardQuery.data.body);
  return (
    <SpaceBetween size="m">
      <Header
        variant="h2"
        actions={
          <RouterLink href={cloudwatchPaths.dashboard(DEFAULT_DASHBOARD_NAME)}>
            Open dashboard
          </RouterLink>
        }
      >
        {DEFAULT_DASHBOARD_NAME}
      </Header>
      {parsed.ok ? (
        <DashboardGrid widgets={parsed.dashboard.widgets} range={range} />
      ) : (
        <Box color="text-status-error">{parsed.error}</Box>
      )}
    </SpaceBetween>
  );
}

/** CloudWatch's Overview (capture 01): getting started without data, else alarms and the default dashboard. */
export function OverviewPage() {
  const navigate = useNavigate();
  const alarmsQuery = useAlarms();
  const dashboardsQuery = useDashboards();
  const [range, setRange] = useState<GraphTimeRange>(DEFAULT_RANGE);
  const [isCreatingDashboard, setIsCreatingDashboard] = useState(false);

  const alarms = alarmsQuery.data ?? [];
  const hasDefaultDashboard = (dashboardsQuery.data ?? []).some(
    (dashboard) => dashboard.name === DEFAULT_DASHBOARD_NAME,
  );
  const isLoading = alarmsQuery.isPending || dashboardsQuery.isPending;

  const createDefaultDashboard: GetStartedCard = {
    text: (
      <>
        Create and name any CloudWatch dashboard <b>{DEFAULT_DASHBOARD_NAME}</b> to display it here.
      </>
    ),
    action: 'Create a default dashboard',
    onClick: () => setIsCreatingDashboard(true),
  };
  const cards: GetStartedCard[] = [
    {
      text: 'Set alarms on any of your metrics to receive notification when your metric crosses your specified threshold.',
      action: 'Create alarms',
      onClick: () => navigate(cloudwatchPaths.createAlarm),
    },
    createDefaultDashboard,
    {
      text: 'Monitor using your existing system, application and custom log files.',
      action: 'View logs',
      onClick: () => navigate(cloudwatchPaths.logGroups),
    },
    {
      text: 'Write rules to indicate which events are of interest to your application and what automated action to take.',
      action: 'View events',
      onClick: () => navigate(externalPaths.eventbridgeRules),
    },
  ];

  function renderContent() {
    if (isLoading) {
      return <LoadingState text="Loading overview" />;
    }
    if (alarms.length === 0 && !hasDefaultDashboard) {
      return <GetStarted cards={cards} />;
    }
    return (
      <SpaceBetween size="l">
        {alarms.length > 0 && <AlarmSummaryContainer alarms={alarms} />}
        {hasDefaultDashboard ? (
          <DefaultDashboard range={range} />
        ) : (
          <Container header={<Header variant="h2">Default dashboard</Header>}>
            <SpaceBetween size="s">
              <Box variant="p">{createDefaultDashboard.text}</Box>
              <Button onClick={createDefaultDashboard.onClick}>
                {createDefaultDashboard.action}
              </Button>
            </SpaceBetween>
          </Container>
        )}
      </SpaceBetween>
    );
  }

  return (
    <SpaceBetween size="l">
      <Header
        variant="h1"
        info={<InfoLink topic="Overview" />}
        actions={
          <SpaceBetween direction="horizontal" size="xs" alignItems="center">
            <GraphTimeRangeControl
              value={range}
              onChange={setRange}
              options={OVERVIEW_RANGES}
              label="Date time range"
            />
            <Box color="text-body-secondary">UTC timezone</Box>
          </SpaceBetween>
        }
      >
        Overview
      </Header>
      {alarmsQuery.error && (
        <ResourceErrorAlert
          error={alarmsQuery.error}
          resourceLabel="alarms"
          onRetry={() => void alarmsQuery.refetch()}
        />
      )}
      {dashboardsQuery.error && (
        <ResourceErrorAlert
          error={dashboardsQuery.error}
          resourceLabel="dashboards"
          onRetry={() => void dashboardsQuery.refetch()}
        />
      )}
      {renderContent()}
      {isCreatingDashboard && (
        <CreateDashboardModal
          initialName={DEFAULT_DASHBOARD_NAME}
          onDismiss={() => setIsCreatingDashboard(false)}
        />
      )}
    </SpaceBetween>
  );
}
