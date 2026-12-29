import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import ContentLayout from '@cloudscape-design/components/content-layout';
import ExpandableSection from '@cloudscape-design/components/expandable-section';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs, {
  type KeyValuePairsProps,
} from '@cloudscape-design/components/key-value-pairs';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Tabs from '@cloudscape-design/components/tabs';
import { useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';

import { isNotFound } from '../../../api/client';
import { CopyableValue } from '../../../components/CopyableValue';
import { InfoLink } from '../../../components/InfoLink';
import { LoadingState } from '../../../components/LoadingState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { RouterLink, useFollowLink } from '../../../components/RouterLink';
import { EMPTY_VALUE } from '../../../config';
import { cloudwatchPaths } from '../../cloudwatch/cloudwatch-paths';
import { TagsTab } from '../components/TagsTab';
import { useHealthCheck, useHealthCheckSources, useHealthStatuses } from '../health-checks-queries';
import { HEALTH_CHECKS_TAB_PARAM, route53Paths } from '../route53-paths';
import { useHealthChecks } from '../route53-queries';
import type { HealthCheck, InsufficientDataStatus } from '../route53-types';
import { AlarmsTab } from './AlarmsTab';
import {
  endpointUrl,
  hasEndpoint,
  HEALTH_CHECKER_REGIONS,
  healthCheckName,
  protocolOf,
  resourceLabel,
  resourceOf,
} from './health-check-format';
import { HealthCheckersTab } from './HealthCheckersTab';
import { HealthCheckMetrics } from './HealthCheckMetrics';
import { type HealthCheckAction, HealthCheckActionModal } from './HealthCheckModals';
import { HealthCheckNotFound } from './HealthCheckNotFound';
import { CurrentStatus, StateIndicator } from './HealthStatus';

const INSUFFICIENT_DATA_LABELS: Record<InsufficientDataStatus, string> = {
  LastKnownStatus: 'Use last known status',
  Healthy: 'Treat as healthy',
  Unhealthy: 'Treat as unhealthy',
};

function yesOrNo(value: boolean): string {
  return value ? 'Yes' : 'No';
}

function ChildHealthChecks({ ids }: { ids: readonly string[] }) {
  const { data: checks } = useHealthChecks();
  const { data: statuses } = useHealthStatuses();
  if (ids.length === 0) return EMPTY_VALUE;
  return (
    <SpaceBetween size="xxs">
      {ids.map((id) => {
        const check = checks?.find((candidate) => candidate.id === id);
        return (
          <SpaceBetween key={id} direction="horizontal" size="xs">
            <RouterLink href={route53Paths.healthCheck(id)}>
              {check ? healthCheckName(check) : id}
            </RouterLink>
            <CurrentStatus status={statuses?.find(({ healthCheckId }) => healthCheckId === id)} />
          </SpaceBetween>
        );
      })}
    </SpaceBetween>
  );
}

function SourceName({ sourceId }: { sourceId: string | null }) {
  const { data: sources } = useHealthCheckSources();
  return sources?.find(({ id }) => id === sourceId)?.name ?? sourceId ?? EMPTY_VALUE;
}

function resourceItems(check: HealthCheck): KeyValuePairsProps.Item[] {
  switch (resourceOf(check)) {
    case 'calculated':
      return [
        {
          label: 'Report healthy when',
          value: `${check.healthThreshold ?? 0} of ${check.childHealthCheckIds.length} health checks are healthy`,
        },
        {
          label: 'Health checks to monitor',
          value: <ChildHealthChecks ids={check.childHealthCheckIds} />,
        },
      ];
    case 'alarm':
      return [
        {
          label: 'CloudWatch alarm',
          value: check.alarm ? (
            <RouterLink href={cloudwatchPaths.alarm(check.alarm.name)}>
              {check.alarm.name}
            </RouterLink>
          ) : (
            EMPTY_VALUE
          ),
        },
        { label: 'CloudWatch Region', value: check.alarm?.region ?? EMPTY_VALUE },
        {
          label: 'Status for INSUFFICIENT state alarm',
          value: check.insufficientDataStatus
            ? INSUFFICIENT_DATA_LABELS[check.insufficientDataStatus]
            : EMPTY_VALUE,
        },
      ];
    default:
      return [
        { label: 'URL', value: endpointUrl(check) },
        {
          label: 'Specified endpoint by',
          value: check.ipAddress === null ? 'Domain name' : 'IP address',
        },
        { label: 'Endpoint visibility', value: check.isPrivateEndpoint ? 'Private' : 'Public' },
      ];
  }
}

function advancedItems(check: HealthCheck): KeyValuePairsProps.Item[] {
  const regions = check.regions.length > 0 ? check.regions : Object.keys(HEALTH_CHECKER_REGIONS);
  const isByIp = check.ipAddress !== null;
  const items: (KeyValuePairsProps.Item | false)[] = [
    { label: 'Request interval', value: `${check.requestInterval ?? EMPTY_VALUE} seconds` },
    { label: 'Failure threshold', value: check.failureThreshold ?? EMPTY_VALUE },
    !check.isPrivateEndpoint && {
      label: 'Latency graphs',
      value: yesOrNo(check.measuresLatency),
    },
    { label: 'SNI', value: yesOrNo(check.sendsServerName) },
    { label: 'Search string', value: check.searchString ?? EMPTY_VALUE },
    { label: 'Protocol', value: protocolOf(check.type) },
    isByIp && { label: 'IP address', value: check.ipAddress },
    { label: isByIp ? 'Host name' : 'Domain name', value: check.domainName ?? EMPTY_VALUE },
    { label: 'Port', value: check.port ?? EMPTY_VALUE },
    { label: 'Path', value: check.path ?? EMPTY_VALUE },
    check.isPrivateEndpoint
      ? { label: 'Health check source', value: <SourceName sourceId={check.healthCheckSourceId} /> }
      : {
          label: 'Health checker Regions',
          value: (
            <>
              {regions.map((region) => (
                <div key={region}>{HEALTH_CHECKER_REGIONS[region] ?? region}</div>
              ))}
            </>
          ),
        },
  ];
  return items.filter((item) => item !== false);
}

function ConfigurationContainer({ check }: { check: HealthCheck }) {
  const { data: statuses } = useHealthStatuses();
  const status = statuses?.find(({ healthCheckId }) => healthCheckId === check.id);
  return (
    <Container
      header={<Header variant="h2">Configuration</Header>}
      footer={
        hasEndpoint(check) && (
          <ExpandableSection variant="footer" headerText="Advanced configuration">
            <KeyValuePairs columns={3} items={advancedItems(check)} />
          </ExpandableSection>
        )
      }
    >
      <KeyValuePairs
        columns={3}
        items={[
          { label: 'ID', value: <CopyableValue label="ID" value={check.id} /> },
          { label: 'State', value: <StateIndicator isDisabled={check.isDisabled} /> },
          { label: 'Status', value: <CurrentStatus status={status} /> },
          ...(hasEndpoint(check) ? [] : [{ label: 'Resource', value: resourceLabel(check) }]),
          ...resourceItems(check),
          { label: 'Inverted', value: yesOrNo(check.isInverted) },
        ]}
      />
    </Container>
  );
}

const TABS = ['metrics', 'alarms', 'checkers', 'tags'] as const;
type TabId = (typeof TABS)[number];
const TAB_LABELS: Record<TabId, string> = {
  metrics: 'Metrics',
  alarms: 'Alarms',
  checkers: 'Health checkers',
  tags: 'Tags',
};

function MetricsTab({ healthCheckId }: { healthCheckId: string }) {
  const followLink = useFollowLink();
  return (
    <HealthCheckMetrics
      healthCheckId={healthCheckId}
      title="Metrics"
      actions={
        <Button href={cloudwatchPaths.metrics} onFollow={followLink}>
          View metrics in CloudWatch
        </Button>
      }
    />
  );
}

function tabContent(tab: TabId, check: HealthCheck) {
  switch (tab) {
    case 'metrics':
      return <MetricsTab healthCheckId={check.id} />;
    case 'alarms':
      return <AlarmsTab healthCheckId={check.id} />;
    case 'checkers':
      return <HealthCheckersTab healthCheck={check} />;
    case 'tags':
      return <TagsTab resourceType="healthcheck" resourceId={check.id} />;
  }
}

function HealthCheckContent({ check }: { check: HealthCheck }) {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  // The health check changes or goes away before its dialog closes
  const [dialog, setDialog] = useState<{
    action: HealthCheckAction;
    healthCheck: HealthCheck;
  } | null>(null);
  const requestedTab = searchParams.get(HEALTH_CHECKS_TAB_PARAM);
  const activeTab = TABS.find((tab) => tab === requestedTab) ?? 'metrics';
  const openDialog = (action: HealthCheckAction) => setDialog({ action, healthCheck: check });

  return (
    <ContentLayout
      header={
        <Header
          variant="h1"
          info={<InfoLink topic="Health check details" />}
          actions={
            <SpaceBetween direction="horizontal" size="xs">
              <Button onClick={() => openDialog('delete')}>Delete</Button>
              <Button onClick={() => openDialog('invert')}>
                {check.isInverted ? 'Stop inverting' : 'Invert'}
              </Button>
              <Button onClick={() => openDialog('disable')}>
                {check.isDisabled ? 'Enable' : 'Disable'}
              </Button>
              <Button
                variant="primary"
                onClick={() => navigate(route53Paths.editHealthCheck(check.id))}
              >
                Edit
              </Button>
            </SpaceBetween>
          }
        >
          {healthCheckName(check)}
        </Header>
      }
    >
      <SpaceBetween size="l">
        <ConfigurationContainer check={check} />
        <Tabs
          activeTabId={activeTab}
          onChange={({ detail }) =>
            setSearchParams({ [HEALTH_CHECKS_TAB_PARAM]: detail.activeTabId }, { replace: true })
          }
          tabs={TABS.map((tab) => ({
            id: tab,
            label: TAB_LABELS[tab],
            // Only the open tab: each one reads its own data
            content: tab === activeTab ? tabContent(tab, check) : undefined,
          }))}
        />
      </SpaceBetween>
      {dialog && (
        <HealthCheckActionModal
          action={dialog.action}
          healthCheck={dialog.healthCheck}
          onDismiss={() => setDialog(null)}
          onDeleted={() => navigate(route53Paths.healthChecks)}
        />
      )}
    </ContentLayout>
  );
}

export function HealthCheckPage() {
  const { healthCheckId = '' } = useParams();
  const { data: check, error, refetch } = useHealthCheck(healthCheckId);

  if (isNotFound(error)) return <HealthCheckNotFound healthCheckId={healthCheckId} />;
  if (error && !check) {
    return (
      <ResourceErrorAlert
        error={error}
        resourceLabel="health check"
        onRetry={() => void refetch()}
      />
    );
  }
  if (!check) return <LoadingState text="Loading health check" />;
  return <HealthCheckContent check={check} />;
}
