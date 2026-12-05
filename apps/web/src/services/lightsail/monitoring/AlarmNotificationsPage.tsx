import Box from '@cloudscape-design/components/box';
import Container from '@cloudscape-design/components/container';
import ContentLayout from '@cloudscape-design/components/content-layout';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table from '@cloudscape-design/components/table';

import { LoadingState } from '../../../components/LoadingState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { RouterLink } from '../../../components/RouterLink';
import { EMPTY_VALUE } from '../../../config';
import { formatDateTime } from '../../../utils/format';
import { lightsailPaths } from '../lightsail-paths';
import { formatAlarmCondition, metricOption } from './monitoring-format';
import { useAlarms, useContactMethods } from './monitoring-queries';
import type { AlarmSummary } from './monitoring-types';

function resourceLink(alarm: AlarmSummary) {
  const name = alarm.monitoredResourceName;
  if (!name) return EMPTY_VALUE;
  if (alarm.monitoredResourceType === 'Instance') {
    return <RouterLink href={lightsailPaths.instance(name, 'metrics')}>{name}</RouterLink>;
  }
  if (alarm.monitoredResourceType === 'RelationalDatabase') {
    return <RouterLink href={lightsailPaths.database(name)}>{name}</RouterLink>;
  }
  if (alarm.monitoredResourceType === 'LoadBalancer') {
    return <RouterLink href={lightsailPaths.loadBalancer(name)}>{name}</RouterLink>;
  }
  return name;
}

function InAlarmSection() {
  const alarms = useAlarms();
  if (alarms.error) {
    return (
      <ResourceErrorAlert
        error={alarms.error}
        resourceLabel="alarms"
        onRetry={() => void alarms.refetch()}
      />
    );
  }
  if (alarms.isPending) return <LoadingState text="Loading alarms" />;
  const inAlarm = alarms.data.filter((alarm) => alarm.state === 'ALARM');
  if (inAlarm.length === 0) {
    return <Box variant="p">You don&apos;t have any alarms with the In alarm state.</Box>;
  }
  return (
    <Table
      variant="embedded"
      items={inAlarm}
      trackBy="name"
      wrapLines
      ariaLabels={{ tableLabel: 'Alarms in the In alarm state' }}
      columnDefinitions={[
        { id: 'name', header: 'Alarm', isRowHeader: true, cell: (alarm) => alarm.name },
        { id: 'resource', header: 'Resource', cell: resourceLink },
        {
          id: 'metric',
          header: 'Metric',
          cell: (alarm) => metricOption(alarm.metricName)?.label ?? alarm.metricName,
        },
        { id: 'condition', header: 'Condition', cell: formatAlarmCondition },
        // GetAlarms has no time of the last state change, so the alarm's creation time stands in
        { id: 'created', header: 'Created', cell: (alarm) => formatDateTime(alarm.createdAt) },
      ]}
    />
  );
}

function PendingContactsSection() {
  const contacts = useContactMethods();
  if (contacts.error) {
    return (
      <ResourceErrorAlert
        error={contacts.error}
        resourceLabel="contacts"
        onRetry={() => void contacts.refetch()}
      />
    );
  }
  if (contacts.isPending) return <LoadingState text="Loading contacts" />;
  const pending = contacts.data.filter(
    (contact) => contact.protocol === 'Email' && contact.status === 'PendingVerification',
  );
  if (pending.length === 0) {
    return (
      <Box variant="p">You don&apos;t have any email contacts that are pending verification.</Box>
    );
  }
  return (
    <Table
      variant="embedded"
      items={pending}
      trackBy="name"
      ariaLabels={{ tableLabel: 'Contacts pending verification' }}
      columnDefinitions={[
        {
          id: 'endpoint',
          header: 'Email address',
          isRowHeader: true,
          cell: (contact) => contact.contactEndpoint,
        },
        { id: 'created', header: 'Added', cell: (contact) => formatDateTime(contact.createdAt) },
      ]}
    />
  );
}

/**
 * Alarm notifications, as captured: alarms in the In alarm state, then email contacts pending
 * verification, with no buttons. The lists (built without a capture) replace the captured
 * "You don't have any ..." lines once there is something to show.
 */
export function AlarmNotificationsPage() {
  return (
    <ContentLayout
      header={
        <Header
          variant="h1"
          description="Displays notifications for any alarms with the In alarm state that you have configured."
        >
          Alarm notifications
        </Header>
      }
    >
      <SpaceBetween size="xl">
        <Container>
          <InAlarmSection />
        </Container>
        <SpaceBetween size="m">
          <Header variant="h2" description="Displays email contacts that are pending verification.">
            Contacts pending verification
          </Header>
          <Container>
            <PendingContactsSection />
          </Container>
        </SpaceBetween>
      </SpaceBetween>
    </ContentLayout>
  );
}
