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
import { useMemo, useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';

import type { ApiError } from '../../../../api/client';
import { DateTimeField } from '../../../../components/DateTimeField';
import { FormActions } from '../../../../components/FormActions';
import { useNotifications, useReportError } from '../../../../shell/notifications';
import { alarmPaths } from '../alarm-paths';
import { useAlarms, useCreateMuteRule, useMuteRules } from '../alarms-queries';
import {
  createMuteRuleValues,
  DURATION_UNIT_OPTIONS,
  timeZoneNames,
  toCreateMuteRuleInput,
  validateMuteRule,
  type DurationUnit,
  type MuteRuleValues,
  type ScheduleType,
} from './mute-rule-model';

const HTTP_CONFLICT = 409;

/** Create mute rule (built without a capture, from the PutAlarmMuteRule settings). */
export function CreateMuteRulePage() {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const alarms = useAlarms();
  const muteRules = useMuteRules();
  const createMuteRule = useCreateMuteRule();
  const [values, setValues] = useState<MuteRuleValues>(createMuteRuleValues);
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const [refusedNames, setRefusedNames] = useState<string[]>([]);
  const existingRules = useMemo(
    () => [
      ...(muteRules.data ?? []),
      ...refusedNames.map((name) => ({
        name,
        arn: '',
        status: null,
        muteType: null,
        expireDate: null,
        lastUpdatedTimestamp: null,
      })),
    ],
    [muteRules.data, refusedNames],
  );
  const errors = hasSubmitted ? validateMuteRule(values, existingRules) : {};
  const zoneOptions = useMemo(
    () => timeZoneNames().map((zone) => ({ value: zone, label: zone })),
    [],
  );
  const alarmOptions = (alarms.data ?? []).map((alarm) => ({
    value: alarm.name,
    label: alarm.name,
  }));
  const isRecurring = values.scheduleType === 'recurring';

  function change(changes: Partial<MuteRuleValues>): void {
    setValues((current) => ({ ...current, ...changes }));
  }

  function submit(event: FormEvent): void {
    event.preventDefault();
    setHasSubmitted(true);
    if (Object.keys(validateMuteRule(values, existingRules)).length > 0) return;
    const input = toCreateMuteRuleInput(values);
    createMuteRule.mutate(input, {
      onSuccess: (rule) => {
        notify({ type: 'success', content: `Successfully created mute rule ${rule.name}.` });
        navigate(alarmPaths.muteRule(rule.name));
      },
      onError: (error: ApiError) => {
        if (error.status === HTTP_CONFLICT) {
          setRefusedNames((current) => [...current, input.name]);
          return;
        }
        reportError(error, `Failed to create mute rule ${input.name}`);
      },
    });
  }

  return (
    <form onSubmit={submit} noValidate>
      <Form
        header={
          <Header
            variant="h1"
            description="Hold back the actions of alarms on a schedule. The alarms still change state and keep their history."
          >
            Create mute rule
          </Header>
        }
        actions={
          <FormActions
            submitLabel="Create mute rule"
            isSubmitting={createMuteRule.isPending}
            onCancel={() => navigate(alarmPaths.muteRules)}
          />
        }
      >
        <SpaceBetween size="l">
          <Container header={<Header variant="h2">Mute rule details</Header>}>
            <SpaceBetween size="l">
              <FormField
                label="Name"
                constraintText="Up to 255 characters. The name cannot be changed later."
                errorText={errors.name}
              >
                <Input
                  value={values.name}
                  ariaLabel="Name"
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
                    onChange={({ detail }) => change({ durationText: detail.value })}
                  />
                  <Select
                    selectedOption={
                      DURATION_UNIT_OPTIONS.find(
                        (option) => option.value === values.durationUnit,
                      ) ?? null
                    }
                    options={DURATION_UNIT_OPTIONS.map((option) => ({ ...option }))}
                    ariaLabel="Duration unit"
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
              {isRecurring && (
                <>
                  <DateTimeField
                    label="Start date - optional"
                    value={values.startDate}
                    description="The rule mutes nothing before this date."
                    constraintText="In UTC. Whole minutes."
                    errorText={errors.startDate}
                    onChange={(startDate) => change({ startDate })}
                  />
                  <DateTimeField
                    label="Expire date - optional"
                    value={values.expireDate}
                    description="The rule mutes nothing after this date."
                    constraintText="In UTC. Whole minutes."
                    errorText={errors.expireDate}
                    onChange={(expireDate) => change({ expireDate })}
                  />
                </>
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
        </SpaceBetween>
      </Form>
    </form>
  );
}
