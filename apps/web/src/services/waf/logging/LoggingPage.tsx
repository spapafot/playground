import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import ButtonDropdown from '@cloudscape-design/components/button-dropdown';
import ColumnLayout from '@cloudscape-design/components/column-layout';
import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import SpaceBetween from '@cloudscape-design/components/space-between';
import StatusIndicator from '@cloudscape-design/components/status-indicator';
import Table from '@cloudscape-design/components/table';
import { type ReactNode, useMemo, useState } from 'react';
import { useParams } from 'react-router-dom';

import { LoadingState } from '../../../components/LoadingState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { RouterLink } from '../../../components/RouterLink';
import { EMPTY_VALUE } from '../../../config';
import { resourceHref } from '../../resource-pages';
import { type PanelDefinition, usePanels } from '../panels/use-panels';
import { type PanelAddress, panelsOfPage, wafKeyFromParams } from '../waf-paths';
import { useLogging } from '../waf-queries';
import type { Logging, WafKey, WebAclDetail } from '../waf-types';
import { WebAclState } from '../web-acls/WebAclState';
import {
  BEHAVIOR_LABELS,
  describeFilter,
  describeRedactedFields,
  destinationNameOf,
  toLoggingDraft,
} from './logging-draft';
import { DisableLoggingDialog, SwitchSampledRequestsDialog } from './LoggingDialogs';
import { LoggingDestinationPanel } from './LoggingDestinationPanel';
import { DEFAULT_ACTION, ruleLabel, toVisibilityDraft } from './visibility-draft';
import { MetricsPanel, SampledRequestsPanel } from './VisibilityPanels';

const DESTINATION = 'destination';
const SAMPLED_REQUESTS = 'sampled-requests';
const METRICS = 'metrics';
const PANELS = [DESTINATION, SAMPLED_REQUESTS, METRICS] as const;

type PanelId = (typeof PANELS)[number];
type DialogId = 'disable-logging' | 'enable-samples' | 'disable-samples';

function loggingPanel({ key, panel }: PanelAddress): PanelDefinition {
  switch (panel) {
    case SAMPLED_REQUESTS:
      return {
        title: 'Edit sampled requests',
        content: <SampledRequestsPanel webAclKey={key} />,
      };
    case METRICS:
      return { title: 'Edit CloudWatch metrics', content: <MetricsPanel webAclKey={key} /> };
    default:
      return {
        title: 'Configure logging destination',
        content: <LoggingDestinationPanel webAclKey={key} />,
      };
  }
}

type SamplesStatus = 'all' | 'some' | 'none';

const SAMPLES_LABELS: Readonly<Record<SamplesStatus, string>> = {
  all: 'Enabled',
  some: 'Enabled for some rules',
  none: 'Disabled',
};

function EnabledStatus({ isEnabled, text }: { isEnabled: boolean; text?: string }) {
  return (
    <StatusIndicator type={isEnabled ? 'success' : 'stopped'}>
      {text ?? (isEnabled ? 'Enabled' : 'Disabled')}
    </StatusIndicator>
  );
}

function LoggingDetails({ logging }: { logging: Logging }) {
  const { destinationArn } = logging;
  const draft = toLoggingDraft({ logging });
  const name = destinationNameOf(destinationArn);
  const href = resourceHref(destinationArn);
  return (
    <KeyValuePairs
      columns={3}
      items={[
        {
          label: 'Destination',
          value: href ? <RouterLink href={href}>{name}</RouterLink> : name,
        },
        { label: 'Redacted fields', value: describeRedactedFields(draft) || EMPTY_VALUE },
        {
          label: 'Filters',
          value:
            draft.filters.length === 0 ? (
              EMPTY_VALUE
            ) : (
              <>
                {draft.filters.map((filter, index) => (
                  <div key={index}>{describeFilter(filter)}</div>
                ))}
                <div>All other requests: {BEHAVIOR_LABELS[draft.defaultBehavior]}</div>
              </>
            ),
        },
      ]}
    />
  );
}

interface LoggingContainerProps {
  webAclKey: WafKey;
  samples: SamplesStatus;
  onEdit: (panel: PanelId) => void;
  onOpenDialog: (dialog: DialogId) => void;
}

function LoggingContainer({ webAclKey, samples, onEdit, onOpenDialog }: LoggingContainerProps) {
  const { data, error, refetch } = useLogging(webAclKey);
  const isOn = Boolean(data?.logging);
  const toItems = (isDestinationDisabled: boolean, isSamplesDisabled = false) => [
    { id: DESTINATION, text: 'Logging destination', disabled: !data || isDestinationDisabled },
    { id: SAMPLED_REQUESTS, text: 'Sampled requests', disabled: isSamplesDisabled },
  ];
  const statusOf = (description: string, title: string, status: ReactNode) => (
    <SpaceBetween size="m">
      <div>
        <Box color="text-body-secondary">{title}</Box>
        <div>{description}</div>
      </div>
      <div>
        <Box color="text-body-secondary">Status</Box>
        {status}
      </div>
    </SpaceBetween>
  );

  return (
    <Container
      header={
        <Header
          variant="h2"
          description="Enable, edit, and disable protection pack (web ACL) traffic logging."
          actions={
            <SpaceBetween direction="horizontal" size="xs">
              <ButtonDropdown
                items={toItems(isOn, samples === 'all')}
                onItemClick={({ detail }) =>
                  detail.id === DESTINATION ? onEdit(DESTINATION) : onOpenDialog('enable-samples')
                }
              >
                Enable
              </ButtonDropdown>
              <ButtonDropdown
                items={toItems(!isOn)}
                onItemClick={({ detail }) => onEdit(detail.id as PanelId)}
              >
                Edit
              </ButtonDropdown>
              <ButtonDropdown
                items={toItems(!isOn, samples === 'none')}
                onItemClick={({ detail }) =>
                  onOpenDialog(detail.id === DESTINATION ? 'disable-logging' : 'disable-samples')
                }
              >
                Disable
              </ButtonDropdown>
            </SpaceBetween>
          }
        >
          Logging
        </Header>
      }
    >
      <SpaceBetween size="l">
        {error && (
          <ResourceErrorAlert
            error={error}
            resourceLabel="the logging configuration"
            onRetry={() => void refetch()}
          />
        )}
        <ColumnLayout columns={2} variant="text-grid">
          {statusOf(
            'Send logs to CloudWatch, S3, or Kinesis for single account/region visibility.',
            'Logging destination',
            data ? (
              <EnabledStatus isEnabled={isOn} />
            ) : error ? (
              EMPTY_VALUE
            ) : (
              <LoadingState text="Loading logging configuration" />
            ),
          )}
          {statusOf(
            "Choose this option to view sample requests within the protection pack's (web ACL's) interface for free visibility into your traffic.",
            'Sampled requests',
            <EnabledStatus isEnabled={samples !== 'none'} text={SAMPLES_LABELS[samples]} />,
          )}
        </ColumnLayout>
        {data?.logging && <LoggingDetails logging={data.logging} />}
      </SpaceBetween>
    </Container>
  );
}

function SampledRequestsContainer({
  webAcl,
  onEdit,
}: {
  webAcl: WebAclDetail;
  onEdit: () => void;
}) {
  const { [DEFAULT_ACTION]: defaultAction, ...rules } = toVisibilityDraft(webAcl);
  const rulesWithout = Object.keys(rules).filter((name) => !rules[name]?.sampledRequests);
  return (
    <Container
      header={
        <Header
          variant="h2"
          description="If you enable sampled requests, samples from the last 3 hours of requests that match the protection pack (web ACL) rules are stored. Sampled requests are free of charge."
          actions={
            <Button ariaLabel="Edit sampled requests" onClick={onEdit}>
              Edit
            </Button>
          }
        >
          Sampled requests
        </Header>
      }
    >
      <KeyValuePairs
        columns={2}
        items={[
          {
            label: 'Sampled requests for protection pack (web ACL) default actions',
            value: <EnabledStatus isEnabled={defaultAction?.sampledRequests ?? false} />,
          },
          ...(rulesWithout.length > 0
            ? [{ label: 'Rules without sampled requests', value: rulesWithout.join(', ') }]
            : []),
        ]}
      />
    </Container>
  );
}

function MetricsContainer({ webAcl, onEdit }: { webAcl: WebAclDetail; onEdit: () => void }) {
  return (
    <Table
      variant="container"
      items={Object.entries(toVisibilityDraft(webAcl))}
      trackBy={([name]) => name}
      columnDefinitions={[
        { id: 'rule', header: 'Rule', cell: ([name]) => ruleLabel(name), isRowHeader: true },
        { id: 'metricName', header: 'Metric name', cell: ([, { metricName }]) => metricName },
        {
          id: 'status',
          header: 'Status',
          cell: ([, { cloudWatchMetrics }]) => <EnabledStatus isEnabled={cloudWatchMetrics} />,
        },
      ]}
      ariaLabels={{ tableLabel: 'CloudWatch metrics' }}
      header={
        <Header
          variant="h2"
          actions={
            <Button ariaLabel="Edit CloudWatch metrics" onClick={onEdit}>
              Edit
            </Button>
          }
        >
          CloudWatch metrics
        </Header>
      }
    />
  );
}

function samplesStatusOf(webAcl: WebAclDetail): SamplesStatus {
  const rows = Object.values(toVisibilityDraft(webAcl));
  if (rows.every(({ sampledRequests }) => sampledRequests)) return 'all';
  return rows.some(({ sampledRequests }) => sampledRequests) ? 'some' : 'none';
}

interface LoggingSettingsProps {
  webAcl: WebAclDetail;
  onEdit: (panel: PanelId) => void;
}

function LoggingSettings({ webAcl, onEdit }: LoggingSettingsProps) {
  const [dialog, setDialog] = useState<DialogId | null>(null);
  const closeDialog = () => setDialog(null);
  return (
    <SpaceBetween size="l">
      <LoggingContainer
        webAclKey={webAcl}
        samples={samplesStatusOf(webAcl)}
        onEdit={onEdit}
        onOpenDialog={setDialog}
      />
      <SampledRequestsContainer webAcl={webAcl} onEdit={() => onEdit(SAMPLED_REQUESTS)} />
      <MetricsContainer webAcl={webAcl} onEdit={() => onEdit(METRICS)} />
      {dialog === 'disable-logging' && (
        <DisableLoggingDialog webAclKey={webAcl} onDismiss={closeDialog} />
      )}
      {(dialog === 'enable-samples' || dialog === 'disable-samples') && (
        <SwitchSampledRequestsDialog
          webAcl={webAcl}
          isEnabling={dialog === 'enable-samples'}
          onDismiss={closeDialog}
        />
      )}
    </SpaceBetween>
  );
}

/** What is kept of the requests to a web ACL: logs, samples and counts. */
export function LoggingPage() {
  const params = useParams();
  const webAclKey = useMemo(() => wafKeyFromParams(params), [params]);
  const addressing = useMemo(() => panelsOfPage(webAclKey, PANELS), [webAclKey]);
  const { open, leaveDialog } = usePanels(addressing, loggingPanel);
  return (
    <SpaceBetween size="l">
      <Header variant="h1">Configure logging</Header>
      <WebAclState webAclKey={webAclKey}>
        {(webAcl) => (
          <LoggingSettings webAcl={webAcl} onEdit={(panel) => open({ key: webAclKey, panel })} />
        )}
      </WebAclState>
      {leaveDialog}
    </SpaceBetween>
  );
}
