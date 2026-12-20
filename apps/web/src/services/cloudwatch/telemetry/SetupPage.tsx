import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import SpaceBetween from '@cloudscape-design/components/space-between';
import StatusIndicator from '@cloudscape-design/components/status-indicator';
import { useState, type ReactNode } from 'react';

import { CopyableValue } from '../../../components/CopyableValue';
import { LoadingState } from '../../../components/LoadingState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { EMPTY_VALUE } from '../../../config';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { formatDateTime } from '../../../utils/format';
import { selectorsText } from './otel-enrichment-form';
import { OTelEnrichmentModal } from './OTelEnrichmentModal';
import { enrichmentStatus } from './telemetry-labels';
import {
  useOTelEnrichment,
  useSetOTelEnrichment,
  useSetTelemetryEnrichment,
  useTelemetryEnrichment,
} from './telemetry-queries';

const RUNNING_STATUS = 'Running';

function ResourceTagsContainer() {
  const enrichment = useTelemetryEnrichment();
  const setEnrichment = useSetTelemetryEnrichment();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const header = (actions?: ReactNode) => (
    <Header
      variant="h2"
      description="Adds the tags of your AWS resources to the telemetry they send, so you can filter and group telemetry by tag. CloudWatch reads the tags through an AWS Resource Explorer managed view."
      actions={actions}
    >
      Resource tags for telemetry
    </Header>
  );
  if (enrichment.isPending) {
    return (
      <Container header={header()}>
        <LoadingState text="Loading resource tags for telemetry" />
      </Container>
    );
  }
  if (enrichment.error) {
    return (
      <ResourceErrorAlert
        error={enrichment.error}
        resourceLabel="resource tags for telemetry"
        onRetry={() => void enrichment.refetch()}
      />
    );
  }
  const { status, resourceExplorerViewArn } = enrichment.data;
  const isRunning = status === RUNNING_STATUS;
  const display = enrichmentStatus(status);

  function change(running: boolean): void {
    setEnrichment.mutate(running, {
      onSuccess: () =>
        notify({
          type: 'success',
          content: running
            ? 'Resource tags for telemetry was turned on.'
            : 'Resource tags for telemetry was turned off.',
        }),
      onError: (error) =>
        reportError(
          error,
          running
            ? 'Failed to turn on resource tags for telemetry'
            : 'Failed to turn off resource tags for telemetry',
        ),
    });
  }

  return (
    <Container
      header={header(
        <Button
          variant={isRunning ? 'normal' : 'primary'}
          loading={setEnrichment.isPending}
          onClick={() => change(!isRunning)}
        >
          {isRunning ? 'Turn off' : 'Turn on'}
        </Button>,
      )}
    >
      <KeyValuePairs
        columns={2}
        items={[
          {
            label: 'Status',
            value: <StatusIndicator type={display.type}>{display.label}</StatusIndicator>,
          },
          {
            label: 'Resource Explorer view',
            value:
              resourceExplorerViewArn === null ? (
                EMPTY_VALUE
              ) : (
                <CopyableValue label="Resource Explorer view ARN" value={resourceExplorerViewArn}>
                  {resourceExplorerViewArn}
                </CopyableValue>
              ),
          },
        ]}
      />
    </Container>
  );
}

function OTelEnrichmentContainer() {
  const enrichment = useOTelEnrichment();
  const setEnrichment = useSetOTelEnrichment();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const [isModalOpen, setIsModalOpen] = useState(false);
  const header = (actions?: ReactNode) => (
    <Header
      variant="h2"
      description="Adds OpenTelemetry resource attributes, such as the resource ARN and its tags, to the metrics of AWS services so you can query them with PromQL."
      actions={actions}
    >
      OTel enrichment
    </Header>
  );
  if (enrichment.isPending) {
    return (
      <Container header={header()}>
        <LoadingState text="Loading OTel enrichment" />
      </Container>
    );
  }
  if (enrichment.error) {
    return (
      <ResourceErrorAlert
        error={enrichment.error}
        resourceLabel="OTel enrichment"
        onRetry={() => void enrichment.refetch()}
      />
    );
  }
  const current = enrichment.data;
  const isRunning = current.status === RUNNING_STATUS;
  const display = enrichmentStatus(current.status);

  function turnOff(): void {
    setEnrichment.mutate(
      { running: false },
      {
        onSuccess: () => notify({ type: 'success', content: 'OTel enrichment was turned off.' }),
        onError: (error) => reportError(error, 'Failed to turn off OTel enrichment'),
      },
    );
  }

  const actions = isRunning ? (
    <SpaceBetween direction="horizontal" size="xs">
      <Button loading={setEnrichment.isPending} onClick={turnOff}>
        Turn off
      </Button>
      <Button onClick={() => setIsModalOpen(true)}>Edit</Button>
    </SpaceBetween>
  ) : (
    <Button variant="primary" onClick={() => setIsModalOpen(true)}>
      Turn on
    </Button>
  );

  return (
    <>
      <Container header={header(actions)}>
        <KeyValuePairs
          columns={3}
          items={[
            {
              label: 'Status',
              value: <StatusIndicator type={display.type}>{display.label}</StatusIndicator>,
            },
            {
              label: 'Resource tag labels',
              value: isRunning
                ? current.enableTagEnrichment
                  ? 'Included'
                  : 'Not included'
                : EMPTY_VALUE,
            },
            { label: 'Last updated', value: formatDateTime(current.lastUpdated) },
            {
              label: 'Included namespaces',
              value: isRunning
                ? selectorsText(current.includeFilters, 'All supported namespaces')
                : EMPTY_VALUE,
            },
            {
              label: 'Excluded namespaces',
              value: isRunning ? selectorsText(current.excludeFilters, EMPTY_VALUE) : EMPTY_VALUE,
            },
          ]}
        />
      </Container>
      {isModalOpen && (
        <OTelEnrichmentModal current={current} onDismiss={() => setIsModalOpen(false)} />
      )}
    </>
  );
}

/** Setup (built without a capture): the account's telemetry settings. */
export function SetupPage() {
  return (
    <SpaceBetween size="l">
      <Header variant="h1" description="Settings for the telemetry of this account in this Region.">
        Setup
      </Header>
      <ResourceTagsContainer />
      <OTelEnrichmentContainer />
    </SpaceBetween>
  );
}
