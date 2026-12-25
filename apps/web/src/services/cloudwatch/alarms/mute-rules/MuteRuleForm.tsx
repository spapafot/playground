import Container from '@cloudscape-design/components/container';
import Form from '@cloudscape-design/components/form';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import Multiselect from '@cloudscape-design/components/multiselect';
import RadioGroup from '@cloudscape-design/components/radio-group';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Textarea from '@cloudscape-design/components/textarea';
import { type FormEvent, type ReactNode, useId, useMemo, useState } from 'react';

import { DateTimeField } from '../../../../components/DateTimeField';
import { FormActions } from '../../../../components/FormActions';
import { useAlarms } from '../alarms-queries';
import type { MuteRuleSummary } from '../alarms-types';
import {
  DURATION_UNIT_OPTIONS,
  timeZoneNames,
  validateMuteRule,
  validateMuteRuleEdit,
  type DurationUnit,
  type MuteRuleValues,
  type ScheduleType,
} from './mute-rule-model';

interface MuteRuleFormProps {
  values: MuteRuleValues;
  /** For an edit: the values of the stored rule. An edit keeps the name. */
  opened?: MuteRuleValues;
  onChange: (changes: Partial<MuteRuleValues>) => void;
  /** Rules whose names a new rule cannot take. */
  existingRules: readonly MuteRuleSummary[];
  isSubmitting: boolean;
  /** Stands above the buttons. */
  notice?: ReactNode;
  /** Called with valid values only. */
  onSubmit: () => void;
  onCancel: () => void;
}

/** The settings of a mute rule (built without a capture, from the PutAlarmMuteRule settings). */
export function MuteRuleForm({
  values,
  opened,
  onChange: change,
  existingRules,
  isSubmitting,
  notice,
  onSubmit,
  onCancel,
}: MuteRuleFormProps) {
  const alarms = useAlarms();
  const [hasSubmitted, setHasSubmitted] = useState(false);
  // A FormField gives its ID to every control in it
  const durationUnitId = useId();
  const isEdit = opened !== undefined;
  const validate = () =>
    opened ? validateMuteRuleEdit(values, opened) : validateMuteRule(values, existingRules);
  const errors = hasSubmitted ? validate() : {};
  const zoneOptions = useMemo(
    () => timeZoneNames().map((zone) => ({ value: zone, label: zone })),
    [],
  );
  const alarmOptions = (alarms.data ?? []).map((alarm) => ({
    value: alarm.name,
    label: alarm.name,
  }));
  const isRecurring = values.scheduleType === 'recurring';

  function submit(event: FormEvent): void {
    event.preventDefault();
    setHasSubmitted(true);
    if (Object.keys(validate()).length > 0) return;
    onSubmit();
  }

  return (
    <form onSubmit={submit} noValidate>
      <Form
        header={
          <Header
            variant="h1"
            description="Hold back the actions of alarms on a schedule. The alarms still change state and keep their history."
          >
            {isEdit ? `Edit ${values.name}` : 'Create mute rule'}
          </Header>
        }
        actions={
          <FormActions
            submitLabel={isEdit ? 'Save changes' : 'Create mute rule'}
            isSubmitting={isSubmitting}
            onCancel={onCancel}
          />
        }
      >
        <SpaceBetween size="l">
          <Container header={<Header variant="h2">Mute rule details</Header>}>
            <SpaceBetween size="l">
              <FormField
                label="Name"
                constraintText={
                  isEdit
                    ? 'The name of a mute rule cannot be changed.'
                    : 'Up to 255 characters. The name cannot be changed later.'
                }
                errorText={errors.name}
              >
                <Input
                  value={values.name}
                  ariaLabel="Name"
                  disabled={isEdit}
                  onChange={({ detail }) => change({ name: detail.value })}
                />
              </FormField>
              <FormField
                label={
                  <>
                    Description - <i>optional</i>
                  </>
                }
                constraintText="Up to 1024 characters."
                errorText={errors.description}
              >
                <Textarea
                  value={values.description}
                  ariaLabel="Description"
                  onChange={({ detail }) => change({ description: detail.value })}
                />
              </FormField>
            </SpaceBetween>
          </Container>
          <Container header={<Header variant="h2">Schedule</Header>}>
            <SpaceBetween size="l">
              <FormField label="Schedule type">
                <RadioGroup
                  value={values.scheduleType}
                  ariaLabel="Schedule type"
                  items={[
                    {
                      value: 'recurring',
                      label: 'Recurring',
                      description: 'Mute on a cron schedule, for example every night.',
                    },
                    {
                      value: 'one-time',
                      label: 'One time',
                      description: 'Mute once, from a date and time.',
                    },
                  ]}
                  onChange={({ detail }) => change({ scheduleType: detail.value as ScheduleType })}
                />
              </FormField>
              {isRecurring ? (
                <FormField
                  label="Cron expression"
                  description="Minute, hour, day of month, month and day of the week, separated by spaces. Names such as MON-FRI work for days and months."
                  constraintText="For example 0 2 * * * mutes every day at 02:00."
                  errorText={errors.cronFields}
                >
                  <Input
                    value={values.cronFields}
                    ariaLabel="Cron expression"
                    placeholder="0 2 * * MON-FRI"
                    onChange={({ detail }) => change({ cronFields: detail.value })}
                  />
                </FormField>
              ) : (
                <DateTimeField
                  label="Mute starts at"
                  value={values.startsAt}
                  constraintText="In the time zone below. Whole minutes."
                  errorText={errors.startsAt}
                  onChange={(startsAt) => change({ startsAt })}
                />
              )}
              <FormField
                label="Duration"
                description="How long the alarms stay muted each time the schedule starts."
                constraintText="1 minute to 15 days."
                errorText={errors.duration}
              >
                <SpaceBetween direction="horizontal" size="xs">
                  <Input
                    value={values.durationText}
                    type="number"
                    inputMode="numeric"
                    ariaLabel="Duration"
                    ariaLabelledby=""
                    onChange={({ detail }) => change({ durationText: detail.value })}
                  />
                  <Select
                    controlId={durationUnitId}
                    selectedOption={
                      DURATION_UNIT_OPTIONS.find(
                        (option) => option.value === values.durationUnit,
                      ) ?? null
                    }
                    options={DURATION_UNIT_OPTIONS.map((option) => ({ ...option }))}
                    ariaLabel="Duration unit"
                    ariaLabelledby=""
                    onChange={({ detail }) =>
                      change({ durationUnit: detail.selectedOption.value as DurationUnit })
                    }
                  />
                </SpaceBetween>
              </FormField>
              <FormField label="Time zone" description="The schedule is read in this time zone.">
                <Select
                  selectedOption={{ value: values.timezone, label: values.timezone }}
                  options={zoneOptions}
                  filteringType="auto"
                  ariaLabel="Time zone"
                  virtualScroll
                  onChange={({ detail }) =>
                    change({ timezone: detail.selectedOption.value ?? values.timezone })
                  }
                />
              </FormField>
              {/* Separate children, so SpaceBetween spaces them (a fragment is one child) */}
              {isRecurring && (
                <DateTimeField
                  label="Start date - optional"
                  value={values.startDate}
                  description="The rule mutes nothing before this date."
                  constraintText="In UTC. Whole minutes."
                  errorText={errors.startDate}
                  onChange={(startDate) => change({ startDate })}
                />
              )}
              {isRecurring && (
                <DateTimeField
                  label="Expire date - optional"
                  value={values.expireDate}
                  description="The rule mutes nothing after this date."
                  constraintText="In UTC. Whole minutes."
                  errorText={errors.expireDate}
                  onChange={(expireDate) => change({ expireDate })}
                />
              )}
            </SpaceBetween>
          </Container>
          <Container header={<Header variant="h2">Target alarms</Header>}>
            <FormField
              label="Alarms"
              description="The alarms whose actions this rule mutes."
              errorText={errors.alarmNames}
            >
              <Multiselect
                selectedOptions={values.alarmNames.map((name) => ({ value: name, label: name }))}
                options={alarmOptions}
                filteringType="auto"
                placeholder="Choose alarms"
                ariaLabel="Alarms"
                statusType={alarms.isPending ? 'loading' : 'finished'}
                loadingText="Loading alarms"
                empty="No alarms. Create an alarm first."
                onChange={({ detail }) =>
                  change({
                    alarmNames: detail.selectedOptions.map((option) => option.value ?? ''),
                  })
                }
              />
            </FormField>
          </Container>
          {notice}
        </SpaceBetween>
      </Form>
    </form>
  );
}
