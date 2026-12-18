import Box from '@cloudscape-design/components/box';
import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import RadioGroup from '@cloudscape-design/components/radio-group';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Textarea from '@cloudscape-design/components/textarea';
import Tiles from '@cloudscape-design/components/tiles';

import { DateTimeField } from '../../../components/DateTimeField';
import { CronField, RateField } from '../schedule-expression/ScheduleExpressionFields';
import {
  buildScheduleExpression,
  FLEXIBLE_WINDOW_OFF,
  SCHEDULE_NAME_CONSTRAINT,
  type ScheduleFormValues,
  type SchedulePattern,
  type SchedulePatternErrors,
} from './schedule-form-model';
import { useScheduleGroups } from './scheduler-queries';
import { listTimeZones } from './time-zones';

const DESCRIPTION_ROWS = 3;
const MINUTES_PER_HOUR = 60;
/** The windows the form offers, in minutes. The API takes any number up to a day. */
const WINDOW_MINUTES = [5, 10, 15, 30, 60, 120, 240, 360, 480, 720, 1440];

function windowLabel(minutes: number): string {
  const hours = minutes / MINUTES_PER_HOUR;
  if (!Number.isInteger(hours)) return `${minutes} minutes`;
  return hours === 1 ? '1 hour' : `${hours} hours`;
}

/** The offered windows, and the stored one when it is none of them. */
function windowOptions(selected: string) {
  const minutes = new Set(WINDOW_MINUTES);
  if (selected && selected !== FLEXIBLE_WINDOW_OFF) minutes.add(Number(selected));
  return [
    { value: FLEXIBLE_WINDOW_OFF, label: 'Off' },
    ...[...minutes]
      .sort((first, second) => first - second)
      .map((value) => ({ value: String(value), label: windowLabel(value) })),
  ];
}

interface SchedulePatternStepProps {
  mode: 'create' | 'edit';
  values: ScheduleFormValues;
  errors: SchedulePatternErrors;
  onChange: (changes: Partial<ScheduleFormValues>) => void;
}

function NameAndDescription({ mode, values, errors, onChange }: SchedulePatternStepProps) {
  const groups = useScheduleGroups();
  return (
    <Container header={<Header variant="h2">Schedule name and description</Header>}>
      <SpaceBetween size="l">
        <FormField
          label="Schedule name"
          constraintText={SCHEDULE_NAME_CONSTRAINT}
          errorText={errors.name}
        >
          <Input
            value={values.name}
            disabled={mode === 'edit'}
            onChange={({ detail }) => onChange({ name: detail.value })}
          />
        </FormField>
        <FormField
          label={
            <span>
              Description - <i>optional</i>
            </span>
          }
          constraintText="Maximum 512 characters."
          errorText={errors.description}
        >
          <Textarea
            value={values.description}
            rows={DESCRIPTION_ROWS}
            onChange={({ detail }) => onChange({ description: detail.value })}
          />
        </FormField>
        <FormField label="Schedule group" errorText={errors.groupName}>
          <Select
            selectedOption={{ value: values.groupName, label: values.groupName }}
            options={(groups.data ?? []).map(({ name }) => ({ value: name, label: name }))}
            disabled={mode === 'edit'}
            statusType={groups.isPending ? 'loading' : groups.isError ? 'error' : 'finished'}
            loadingText="Loading schedule groups"
            errorText="The schedule groups couldn't be loaded."
            onChange={({ detail }) => onChange({ groupName: detail.selectedOption.value ?? '' })}
          />
        </FormField>
      </SpaceBetween>
    </Container>
  );
}

function RecurringFields({ values, errors, onChange }: SchedulePatternStepProps) {
  return (
    <SpaceBetween size="l">
      <FormField label="Schedule type" stretch>
        <RadioGroup
          value={values.pattern}
          ariaLabel="Schedule type"
          items={[
            {
              value: 'cron',
              label: 'Cron-based schedule',
              description:
                'Runs at a specific time, such as 8:00 a.m. on the first Monday of the month.',
            },
            {
              value: 'rate',
              label: 'Rate-based schedule',
              description: 'Runs at a regular rate, such as every 10 minutes.',
            },
          ]}
          onChange={({ detail }) => onChange({ pattern: detail.value as SchedulePattern })}
        />
      </FormField>
      {values.pattern === 'cron' ? (
        <CronField
          cron={values.cron}
          errorText={errors.cron}
          onChange={(cron) => onChange({ cron })}
        />
      ) : (
        <RateField
          rate={values.rate}
          errorText={errors.rate}
          onChange={(rate) => onChange({ rate })}
        />
      )}
      <KeyValuePairs
        items={[
          {
            label: 'Schedule expression',
            value: <Box variant="code">{buildScheduleExpression(values)}</Box>,
          },
        ]}
      />
    </SpaceBetween>
  );
}

function Timeframe({ values, errors, onChange }: SchedulePatternStepProps) {
  return (
    <Container
      header={
        <Header variant="h2" description="When the schedule starts and stops.">
          Timeframe
        </Header>
      }
    >
      <SpaceBetween size="l">
        <DateTimeField
          label="Start date and time - optional"
          value={values.startAt}
          constraintText={`Time zone: ${values.timeZone}.`}
          errorText={errors.startAt}
          onChange={(startAt) => onChange({ startAt })}
        />
        <DateTimeField
          label="End date and time - optional"
          value={values.endAt}
          constraintText={`Time zone: ${values.timeZone}.`}
          errorText={errors.endAt}
          onChange={(endAt) => onChange({ endAt })}
        />
      </SpaceBetween>
    </Container>
  );
}

export function SchedulePatternStep(props: SchedulePatternStepProps) {
  const { values, errors, onChange } = props;
  const isOneTime = values.pattern === 'one-time';
  const flexibleWindows = windowOptions(values.flexibleWindow);
  const timeZones = [...new Set([values.timeZone, ...listTimeZones()])].map((value) => ({ value }));

  return (
    <SpaceBetween size="l">
      <NameAndDescription {...props} />
      <Container header={<Header variant="h2">Schedule pattern</Header>}>
        <SpaceBetween size="l">
          <FormField label="Occurrence" stretch>
            <Tiles
              value={isOneTime ? 'one-time' : 'recurring'}
              ariaLabel="Occurrence"
              items={[
                { value: 'one-time', label: 'One-time schedule' },
                { value: 'recurring', label: 'Recurring schedule' },
              ]}
              onChange={({ detail }) =>
                onChange({ pattern: detail.value === 'one-time' ? 'one-time' : 'cron' })
              }
            />
          </FormField>
          <FormField label="Time zone" description="The time zone for the schedule.">
            <Select
              selectedOption={{ value: values.timeZone, label: values.timeZone }}
              options={timeZones}
              filteringType="auto"
              onChange={({ detail }) =>
                onChange({ timeZone: detail.selectedOption.value ?? values.timeZone })
              }
            />
          </FormField>
          {isOneTime ? (
            <DateTimeField
              label="Date and time"
              value={values.runAt}
              constraintText={`Time zone: ${values.timeZone}. Use the 24-hour format.`}
              errorText={errors.runAt}
              onChange={(runAt) => onChange({ runAt })}
            />
          ) : (
            <RecurringFields {...props} />
          )}
          <FormField
            label="Flexible time window"
            description="EventBridge Scheduler invokes the target at some time inside the window."
            errorText={errors.flexibleWindow}
          >
            <Select
              selectedOption={
                flexibleWindows.find(({ value }) => value === values.flexibleWindow) ?? null
              }
              options={flexibleWindows}
              placeholder="Select"
              onChange={({ detail }) =>
                onChange({ flexibleWindow: detail.selectedOption.value ?? '' })
              }
            />
          </FormField>
        </SpaceBetween>
      </Container>
      {!isOneTime && <Timeframe {...props} />}
    </SpaceBetween>
  );
}
