import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Checkbox from '@cloudscape-design/components/checkbox';
import ColumnLayout from '@cloudscape-design/components/column-layout';
import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import Modal from '@cloudscape-design/components/modal';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Toggle from '@cloudscape-design/components/toggle';
import { useState } from 'react';

import { dialogFailure } from '../../../components/dialog-failure';
import { DialogError } from '../../../components/DialogError';
import { DoubleClickGuard } from '../../../components/DoubleClickGuard';
import { useNotifications } from '../../../shell/notifications';
import { formatState } from '../lightsail-format';
import {
  ALARM_PERIOD_MINUTES,
  ALARM_STATE_LABELS,
  COMPARISON_OPERATORS,
  defaultAlarmName,
  fromGraphValue,
  type InstanceMetricOption,
  MAX_EVALUATION_PERIODS,
  TREAT_MISSING_DATA_OPTIONS,
} from './monitoring-format';
import { ALARM_STATES, alarmDraftErrors, type AlarmDraft, toggleItem } from './alarm-form';
import { usePutAlarm } from './monitoring-queries';
import type { ContactMethodSummary, ContactProtocol } from './monitoring-types';

interface AddAlarmModalProps {
  /** False hides it while a contact is being added, keeping what was typed. */
  visible: boolean;
  instanceName: string;
  metric: InstanceMetricOption;
  existingAlarmNames: readonly string[];
  contacts: readonly ContactMethodSummary[];
  onAddContact: (protocol: ContactProtocol) => void;
  onDismiss: () => void;
}

/**
 * "Add alarm" on the instance Metrics tab (built without a capture): the condition, the
 * datapoints and periods, missing data and the notifications with the account's contacts.
 */
export function AddAlarmModal({
  visible,
  instanceName,
  metric,
  existingAlarmNames,
  contacts,
  onAddContact,
  onDismiss,
}: AddAlarmModalProps) {
  const [draft, setDraft] = useState<AlarmDraft>(() => ({
    alarmName: defaultAlarmName(instanceName, metric.metricName, existingAlarmNames),
    comparisonOperator: 'GreaterThanOrEqualToThreshold',
    threshold: '',
    datapointsToAlarm: '1',
    evaluationPeriods: '1',
    treatMissingData: 'missing',
    notificationEnabled: true,
    contactProtocols: [],
    notificationTriggers: ['ALARM'],
  }));
  const [isSubmitted, setSubmitted] = useState(false);
  const putAlarm = usePutAlarm();
  const { notify } = useNotifications();
  const failure = dialogFailure(putAlarm.error, 'Failed to create the alarm');
  const errors = isSubmitted ? alarmDraftErrors(draft, existingAlarmNames) : {};

  function change(changes: Partial<AlarmDraft>): void {
    setDraft((current) => ({ ...current, ...changes }));
  }

  function create(): void {
    setSubmitted(true);
    if (Object.keys(alarmDraftErrors(draft, existingAlarmNames)).length > 0) return;
    const alarmName = draft.alarmName.trim();
    const available = new Set(contacts.map((contact) => contact.protocol));
    putAlarm.mutate(
      {
        alarmName,
        metricName: metric.metricName,
        monitoredResourceName: instanceName,
        comparisonOperator: draft.comparisonOperator,
        threshold: fromGraphValue(metric.metricName, Number(draft.threshold)),
        evaluationPeriods: Number(draft.evaluationPeriods),
        datapointsToAlarm: Number(draft.datapointsToAlarm),
        treatMissingData: draft.treatMissingData,
        contactProtocols: draft.contactProtocols.filter((protocol) => available.has(protocol)),
        notificationTriggers: draft.notificationTriggers,
        notificationEnabled: draft.notificationEnabled,
      },
      {
        onSuccess: () => {
          notify({ type: 'success', content: `Created the alarm ${alarmName}.` });
          onDismiss();
        },
      },
    );
  }

  function renderContact(protocol: ContactProtocol, label: string, addText: string) {
    const contact = contacts.find((candidate) => candidate.protocol === protocol);
    return (
      <SpaceBetween direction="horizontal" size="s" alignItems="center">
        <Checkbox
          checked={draft.contactProtocols.includes(protocol) && contact !== undefined}
          disabled={!contact || !draft.notificationEnabled}
          description={
            contact
              ? `${contact.contactEndpoint} (${formatState(contact.status)})`
              : `No ${protocol === 'Email' ? 'email' : 'SMS'} contact yet.`
          }
          onChange={({ detail }) =>
            change({
              contactProtocols: toggleItem(draft.contactProtocols, protocol, detail.checked),
            })
          }
        >
          {label}
        </Checkbox>
        <Button
          onClick={() => {
            // A contact added from here is meant for this alarm; the submit drops the protocol
            // again if the contact is not created
            change({ contactProtocols: toggleItem(draft.contactProtocols, protocol, true) });
            onAddContact(protocol);
          }}
        >
          {addText}
        </Button>
      </SpaceBetween>
    );
  }

  const operator = COMPARISON_OPERATORS.find((option) => option.value === draft.comparisonOperator);
  const missingData = TREAT_MISSING_DATA_OPTIONS.find(
    (option) => option.value === draft.treatMissingData,
  );

  return (
    <Modal
      visible={visible}
      size="medium"
      header="Add alarm"
      onDismiss={onDismiss}
      footer={
        <Box float="right">
          <SpaceBetween direction="horizontal" size="xs">
            <Button variant="link" onClick={onDismiss}>
              Cancel
            </Button>
            <DoubleClickGuard>
              <Button variant="primary" loading={putAlarm.isPending} onClick={create}>
                Create alarm
              </Button>
            </DoubleClickGuard>
          </SpaceBetween>
        </Box>
      }
    >
      <SpaceBetween size="l">
        <Box variant="p">
          An alarm on {metric.label} of {instanceName}. The emulator does not evaluate alarms: a new
          alarm stays Insufficient data until you test it.
        </Box>
        <FormField label="Alarm name" errorText={errors.alarmName}>
          <Input
            value={draft.alarmName}
            onChange={({ detail }) => change({ alarmName: detail.value })}
          />
        </FormField>
        <FormField
          label="Condition"
          description={`Alarm when ${metric.label} is:`}
          errorText={errors.threshold}
        >
          <ColumnLayout columns={2}>
            <Select
              ariaLabel="Comparison"
              selectedOption={operator ? { value: operator.value, label: operator.label } : null}
              options={COMPARISON_OPERATORS.map((option) => ({
                value: option.value,
                label: option.label,
              }))}
              onChange={({ detail }) => {
                const value = COMPARISON_OPERATORS.find(
                  (option) => option.value === detail.selectedOption.value,
                )?.value;
                if (value) change({ comparisonOperator: value });
              }}
            />
            <Input
              ariaLabel={`Threshold (${metric.thresholdUnit})`}
              type="number"
              inputMode="decimal"
              value={draft.threshold}
              placeholder={metric.thresholdUnit}
              onChange={({ detail }) => change({ threshold: detail.value })}
            />
          </ColumnLayout>
        </FormField>
        <FormField
          label="Datapoints to alarm"
          description={`How many of the last evaluation periods (${ALARM_PERIOD_MINUTES} minutes each) must breach the threshold.`}
          constraintText={`Up to ${MAX_EVALUATION_PERIODS} periods (24 hours).`}
          errorText={errors.periods}
        >
          <SpaceBetween direction="horizontal" size="xs" alignItems="center">
            <Input
              ariaLabel="Datapoints to alarm"
              type="number"
              inputMode="numeric"
              value={draft.datapointsToAlarm}
              onChange={({ detail }) => change({ datapointsToAlarm: detail.value })}
            />
            <Box>out of</Box>
            <Input
              ariaLabel="Evaluation periods"
              type="number"
              inputMode="numeric"
              value={draft.evaluationPeriods}
              onChange={({ detail }) => change({ evaluationPeriods: detail.value })}
            />
          </SpaceBetween>
        </FormField>
        <FormField label="If data is missing">
          <Select
            ariaLabel="If data is missing"
            selectedOption={
              missingData ? { value: missingData.value, label: missingData.label } : null
            }
            options={TREAT_MISSING_DATA_OPTIONS.map((option) => ({
              value: option.value,
              label: option.label,
            }))}
            onChange={({ detail }) => {
              const value = TREAT_MISSING_DATA_OPTIONS.find(
                (option) => option.value === detail.selectedOption.value,
              )?.value;
              if (value) change({ treatMissingData: value });
            }}
          />
        </FormField>
        <FormField label="Notifications" errorText={errors.triggers}>
          <SpaceBetween size="s">
            <Toggle
              checked={draft.notificationEnabled}
              onChange={({ detail }) => change({ notificationEnabled: detail.checked })}
            >
              Notifications are {draft.notificationEnabled ? 'on' : 'off'}
            </Toggle>
            {renderContact('Email', 'Email', 'Add email contact')}
            {renderContact('SMS', 'SMS text message', 'Add SMS contact')}
            <Box variant="small" color="text-body-secondary">
              Notify when the alarm changes to:
            </Box>
            <SpaceBetween direction="horizontal" size="m">
              {ALARM_STATES.map((state) => (
                <Checkbox
                  key={state}
                  checked={draft.notificationTriggers.includes(state)}
                  disabled={!draft.notificationEnabled}
                  onChange={({ detail }) =>
                    change({
                      notificationTriggers: toggleItem(
                        draft.notificationTriggers,
                        state,
                        detail.checked,
                      ),
                    })
                  }
                >
                  {ALARM_STATE_LABELS[state]}
                </Checkbox>
              ))}
            </SpaceBetween>
          </SpaceBetween>
        </FormField>
        {failure && <DialogError error={failure} />}
      </SpaceBetween>
    </Modal>
  );
}
