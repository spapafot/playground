import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import ButtonDropdown from '@cloudscape-design/components/button-dropdown';
import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Modal from '@cloudscape-design/components/modal';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import StatusIndicator from '@cloudscape-design/components/status-indicator';
import Table from '@cloudscape-design/components/table';
import { type ReactNode, useState } from 'react';

import { DoubleClickGuard } from '../../../components/DoubleClickGuard';
import { EmptyState } from '../../../components/EmptyState';
import { MetricChart } from '../../../components/MetricChart';
import { MetricTimeRangeControl } from '../../../components/MetricTimeRangeControl';
import { metricTimeWindow, type MetricTimeRangeId } from '../../../components/metric-time-range';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { formatDateTime } from '../../../utils/format';
import { ResourceStateIndicator } from '../components/ResourceStateIndicator';
import { AddAlarmModal } from './AddAlarmModal';
import { ContactMethodModal } from './ContactMethodModal';
import {
  alarmStateType,
  formatAlarmCondition,
  formatAlarmNotifications,
  formatAlarmState,
  INSTANCE_METRIC_OPTIONS,
  type InstanceMetricOption,
  toGraphValue,
} from './monitoring-format';
import {
  useAlarms,
  useContactMethods,
  useDeleteAlarm,
  useDeleteContactMethod,
  useInstanceMetric,
  useSendEmailVerification,
  useTestAlarm,
} from './monitoring-queries';
import type {
  AlarmState,
  AlarmSummary,
  ContactMethodSummary,
  ContactProtocol,
} from './monitoring-types';

const DEFAULT_RANGE: MetricTimeRangeId = '1d';
const DEFAULT_METRIC = INSTANCE_METRIC_OPTIONS[0] as InstanceMetricOption;

function MetricGraph({
  instanceName,
  metric,
  onMetricChange,
  alarms,
}: {
  instanceName: string;
  metric: InstanceMetricOption;
  onMetricChange: (metric: InstanceMetricOption) => void;
  alarms: readonly AlarmSummary[];
}) {
  const [range, setRange] = useState<MetricTimeRangeId>(DEFAULT_RANGE);
  const { data, error, isPending, isFetching, refetch } = useInstanceMetric(
    instanceName,
    metric.metricName,
    range,
  );
  const timeWindow = data?.window ?? metricTimeWindow(range);

  return (
    <Container
      header={
        <Header
          variant="h2"
          description="The emulator answers one data point with the value 0 for each read, so the graphs stay flat."
          actions={
            <SpaceBetween direction="horizontal" size="xs" alignItems="center">
              <MetricTimeRangeControl value={range} onChange={setRange} />
              <Button
                iconName="refresh"
                ariaLabel="Refresh metrics"
                loading={isFetching && !isPending}
                onClick={() => void refetch()}
              />
            </SpaceBetween>
          }
        >
          Metrics
        </Header>
      }
    >
      <SpaceBetween size="m">
        <FormField label="Metric" description={metric.description}>
          <Select
            ariaLabel="Metric"
            selectedOption={{ value: metric.metricName, label: metric.label }}
            options={INSTANCE_METRIC_OPTIONS.map((option) => ({
              value: option.metricName,
              label: option.label,
            }))}
            onChange={({ detail }) => {
              const next = INSTANCE_METRIC_OPTIONS.find(
                (option) => option.metricName === detail.selectedOption.value,
              );
              if (next) onMetricChange(next);
            }}
          />
        </FormField>
        {error ? (
          <ResourceErrorAlert
            error={error}
            resourceLabel="metrics"
            onRetry={() => void refetch()}
          />
        ) : (
          <MetricChart
            series={data?.metrics ?? []}
            startTime={timeWindow.startTime}
            endTime={timeWindow.endTime}
            status={isPending ? 'loading' : 'finished'}
            ariaLabel={`${metric.label} graph`}
            unit={metric.unit}
            valueFormatter={metric.valueFormatter}
            thresholds={alarms.map((alarm) => ({
              label: `${alarm.name} threshold`,
              value: toGraphValue(alarm.metricName, alarm.threshold),
            }))}
            hideLegend={alarms.length === 0}
          />
        )}
        <Box variant="small" color="text-body-secondary">
          Times are in UTC.
        </Box>
      </SpaceBetween>
    </Container>
  );
}

type OpenModal =
  | { kind: 'add-alarm' }
  | { kind: 'delete-alarm'; alarm: AlarmSummary }
  | { kind: 'delete-contact'; contact: ContactMethodSummary }
  | null;

function ConfirmModal({
  header,
  children,
  isPending,
  onConfirm,
  onDismiss,
}: {
  header: string;
  children: ReactNode;
  isPending: boolean;
  onConfirm: () => void;
  onDismiss: () => void;
}) {
  return (
    <Modal
      visible
      header={header}
      onDismiss={onDismiss}
      footer={
        <Box float="right">
          <SpaceBetween direction="horizontal" size="xs">
            <Button variant="link" onClick={onDismiss}>
              Cancel
            </Button>
            <DoubleClickGuard>
              <Button variant="primary" loading={isPending} onClick={onConfirm}>
                Delete
              </Button>
            </DoubleClickGuard>
          </SpaceBetween>
        </Box>
      }
    >
      {children}
    </Modal>
  );
}

/**
 * The instance's Metrics tab (built without a capture): a metric picker and its graph with the
 * time range control, the alarms on that metric (add, test, delete) and the notification
 * contacts the alarms can use.
 */
export function InstanceMetricsTab({ instanceName }: { instanceName: string }) {
  const [metric, setMetric] = useState<InstanceMetricOption>(DEFAULT_METRIC);
  const [openModal, setOpenModal] = useState<OpenModal>(null);
  const [contactProtocol, setContactProtocol] = useState<ContactProtocol | null>(null);
  const alarms = useAlarms();
  const contacts = useContactMethods();
  const deleteAlarm = useDeleteAlarm();
  const testAlarm = useTestAlarm();
  const deleteContact = useDeleteContactMethod();
  const sendVerification = useSendEmailVerification();
  const { notify } = useNotifications();
  const reportError = useReportError();

  const instanceAlarms = (alarms.data ?? []).filter(
    (alarm) => alarm.monitoredResourceName === instanceName,
  );
  const metricAlarms = instanceAlarms.filter((alarm) => alarm.metricName === metric.metricName);
  const contactList = contacts.data ?? [];

  function runTest(alarm: AlarmSummary, state: AlarmState): void {
    testAlarm.mutate(
      { name: alarm.name, state },
      {
        onSuccess: () =>
          notify({
            type: 'success',
            content: `Set the alarm ${alarm.name} to ${formatAlarmState(state)}.`,
          }),
        onError: (error) => reportError(error, `Failed to test the alarm ${alarm.name}`),
      },
    );
  }

  function confirmDeleteAlarm(alarm: AlarmSummary): void {
    deleteAlarm.mutate(alarm.name, {
      onSuccess: () => {
        notify({ type: 'success', content: `Deleted the alarm ${alarm.name}.` });
        setOpenModal(null);
      },
      onError: (error) => {
        reportError(error, `Failed to delete the alarm ${alarm.name}`);
        setOpenModal(null);
      },
    });
  }

  function confirmDeleteContact(contact: ContactMethodSummary): void {
    deleteContact.mutate(contact.protocol as ContactProtocol, {
      onSuccess: () => {
        notify({ type: 'success', content: `Deleted the contact ${contact.contactEndpoint}.` });
        setOpenModal(null);
      },
      onError: (error) => {
        reportError(error, `Failed to delete the contact ${contact.contactEndpoint}`);
        setOpenModal(null);
      },
    });
  }

  function resendVerification(contact: ContactMethodSummary): void {
    sendVerification.mutate(undefined, {
      onSuccess: () =>
        notify({
          type: 'success',
          content: `Sent a verification email to ${contact.contactEndpoint}. The emulator sends nothing, so the contact stays pending verification.`,
        }),
      onError: (error) => reportError(error, 'Failed to send the verification email'),
    });
  }

  return (
    <SpaceBetween size="l">
      <MetricGraph
        instanceName={instanceName}
        metric={metric}
        onMetricChange={setMetric}
        alarms={metricAlarms}
      />
      <Table<AlarmSummary>
        items={metricAlarms}
        trackBy="name"
        wrapLines
        variant="container"
        loading={alarms.isPending}
        loadingText="Loading alarms"
        ariaLabels={{ tableLabel: 'Alarms' }}
        header={
          <Header
            variant="h2"
            counter={`(${metricAlarms.length})`}
            description={
              metric.canAlarm
                ? `Alarms on ${metric.label} of this instance. The emulator never evaluates alarms: they stay Insufficient data until you test them.`
                : `The emulator's alarms cannot watch ${metric.label}, though it answers the metric's data.`
            }
            actions={
              <Button
                variant="primary"
                disabled={!metric.canAlarm}
                onClick={() => setOpenModal({ kind: 'add-alarm' })}
              >
                Add alarm
              </Button>
            }
          >
            Alarms
          </Header>
        }
        columnDefinitions={[
          { id: 'name', header: 'Name', isRowHeader: true, cell: (alarm) => alarm.name },
          { id: 'condition', header: 'Condition', cell: formatAlarmCondition },
          { id: 'notifications', header: 'Notifications', cell: formatAlarmNotifications },
          {
            id: 'state',
            minWidth: 160,
            header: 'State',
            cell: (alarm) => (
              <StatusIndicator type={alarmStateType(alarm.state)}>
                {formatAlarmState(alarm.state)}
              </StatusIndicator>
            ),
          },
          {
            id: 'actions',
            header: 'Actions',
            cell: (alarm) => (
              <ButtonDropdown
                variant="inline-icon"
                ariaLabel={`Actions for ${alarm.name}`}
                expandToViewport
                items={[
                  {
                    text: 'Test alarm',
                    items: [
                      { id: 'ALARM', text: 'Test alarm: In alarm' },
                      { id: 'OK', text: 'Test alarm: OK' },
                    ],
                  },
                  { id: 'delete', text: 'Delete alarm' },
                ]}
                onItemClick={({ detail }) => {
                  if (detail.id === 'delete') setOpenModal({ kind: 'delete-alarm', alarm });
                  if (detail.id === 'ALARM' || detail.id === 'OK') runTest(alarm, detail.id);
                }}
              />
            ),
          },
        ]}
        empty={
          alarms.error ? (
            <ResourceErrorAlert
              error={alarms.error}
              resourceLabel="alarms"
              onRetry={() => void alarms.refetch()}
            />
          ) : (
            <EmptyState
              title="No alarms"
              description={`There are no alarms on ${metric.label} of this instance.`}
            />
          )
        }
      />
      <Table<ContactMethodSummary>
        items={contactList}
        trackBy="protocol"
        variant="container"
        loading={contacts.isPending}
        loadingText="Loading contacts"
        ariaLabels={{ tableLabel: 'Notification contacts' }}
        header={
          <Header
            variant="h2"
            counter={`(${contactList.length})`}
            description="Alarm notifications go to one email address and one mobile number in the Region."
            actions={
              <SpaceBetween direction="horizontal" size="xs">
                <Button onClick={() => setContactProtocol('Email')}>Add email contact</Button>
                <Button onClick={() => setContactProtocol('SMS')}>Add SMS contact</Button>
              </SpaceBetween>
            }
          >
            Notification contacts
          </Header>
        }
        columnDefinitions={[
          {
            id: 'protocol',
            header: 'Protocol',
            cell: (contact) => (contact.protocol === 'SMS' ? 'SMS text message' : 'Email'),
          },
          {
            id: 'endpoint',
            header: 'Contact',
            isRowHeader: true,
            cell: (contact) => contact.contactEndpoint,
          },
          {
            id: 'status',
            header: 'Status',
            cell: (contact) => <ResourceStateIndicator state={contact.status} />,
          },
          { id: 'created', header: 'Added', cell: (contact) => formatDateTime(contact.createdAt) },
          {
            id: 'actions',
            header: 'Actions',
            cell: (contact) => (
              <SpaceBetween direction="horizontal" size="xs">
                {contact.protocol === 'Email' && contact.status === 'PendingVerification' && (
                  <DoubleClickGuard>
                    <Button
                      variant="inline-link"
                      loading={sendVerification.isPending}
                      onClick={() => resendVerification(contact)}
                    >
                      Resend verification
                    </Button>
                  </DoubleClickGuard>
                )}
                <Button
                  variant="inline-link"
                  onClick={() => setOpenModal({ kind: 'delete-contact', contact })}
                >
                  Delete
                </Button>
              </SpaceBetween>
            ),
          },
        ]}
        empty={
          contacts.error ? (
            <ResourceErrorAlert
              error={contacts.error}
              resourceLabel="contacts"
              onRetry={() => void contacts.refetch()}
            />
          ) : (
            <EmptyState
              title="No contacts"
              description="Add an email address or a mobile number to be notified of alarms."
            />
          )
        }
      />
      {openModal?.kind === 'add-alarm' && (
        <AddAlarmModal
          visible={contactProtocol === null}
          instanceName={instanceName}
          metric={metric}
          existingAlarmNames={(alarms.data ?? []).map((alarm) => alarm.name)}
          contacts={contactList}
          onAddContact={setContactProtocol}
          onDismiss={() => setOpenModal(null)}
        />
      )}
      {contactProtocol && (
        <ContactMethodModal
          protocol={contactProtocol}
          current={contactList.find((contact) => contact.protocol === contactProtocol)}
          onDismiss={() => setContactProtocol(null)}
        />
      )}
      {openModal?.kind === 'delete-alarm' && (
        <ConfirmModal
          header={`Delete ${openModal.alarm.name}?`}
          isPending={deleteAlarm.isPending}
          onConfirm={() => confirmDeleteAlarm(openModal.alarm)}
          onDismiss={() => setOpenModal(null)}
        >
          Deleting the alarm <strong>{openModal.alarm.name}</strong> stops its notifications. This
          cannot be undone.
        </ConfirmModal>
      )}
      {openModal?.kind === 'delete-contact' && (
        <ConfirmModal
          header={`Delete ${openModal.contact.contactEndpoint}?`}
          isPending={deleteContact.isPending}
          onConfirm={() => confirmDeleteContact(openModal.contact)}
          onDismiss={() => setOpenModal(null)}
        >
          Alarms stop notifying <strong>{openModal.contact.contactEndpoint}</strong>.
        </ConfirmModal>
      )}
    </SpaceBetween>
  );
}
