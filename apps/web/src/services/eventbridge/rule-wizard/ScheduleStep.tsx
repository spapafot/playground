import Box from '@cloudscape-design/components/box';
import ColumnLayout from '@cloudscape-design/components/column-layout';
import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Grid from '@cloudscape-design/components/grid';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import RadioGroup from '@cloudscape-design/components/radio-group';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';

import {
  buildScheduleExpression,
  type CronFields,
  type RateUnit,
  type RuleWizardValues,
  type ScheduleErrors,
  type ScheduleMode,
} from './rule-wizard-model';

const RATE_UNIT_OPTIONS: Array<{ value: RateUnit; label: string }> = [
  { value: 'minutes', label: 'minutes' },
  { value: 'hours', label: 'hours' },
  { value: 'days', label: 'days' },
];

const CRON_FIELDS: Array<{ field: keyof CronFields; label: string }> = [
  { field: 'minutes', label: 'Minutes' },
  { field: 'hours', label: 'Hours' },
  { field: 'dayOfMonth', label: 'Day of month' },
  { field: 'month', label: 'Month' },
  { field: 'dayOfWeek', label: 'Day of the week' },
  { field: 'year', label: 'Year' },
];

const RATE_VALUE_COLUMNS = 4;
const RATE_UNIT_COLUMNS = 4;

interface ScheduleStepProps {
  values: RuleWizardValues;
  errors: ScheduleErrors;
  onChange: (changes: Partial<RuleWizardValues>) => void;
}

export function ScheduleStep({ values, errors, onChange }: ScheduleStepProps) {
  const selectedUnit =
    RATE_UNIT_OPTIONS.find((option) => option.value === values.rateUnit) ?? RATE_UNIT_OPTIONS[0];

  function changeCron(field: keyof CronFields, value: string): void {
    onChange({ cron: { ...values.cron, [field]: value } });
  }

  return (
    <Container header={<Header variant="h2">Schedule pattern</Header>}>
      <SpaceBetween size="l">
        <FormField label="Schedule pattern" stretch>
          <RadioGroup
            value={values.scheduleMode}
            ariaLabel="Schedule pattern"
            items={[
              {
                value: 'rate',
                label: 'A schedule that runs at a regular rate, such as every 10 minutes.',
              },
              {
                value: 'cron',
                label:
                  'A fine-grained schedule that runs at a specific time, such as 8:00 a.m. PST ' +
                  'on the first Monday of every month.',
              },
            ]}
            onChange={({ detail }) => onChange({ scheduleMode: detail.value as ScheduleMode })}
          />
        </FormField>
        {values.scheduleMode === 'rate' ? (
          <FormField label="Rate expression" errorText={errors.rateValue} stretch>
            <Grid
              gridDefinition={[{ colspan: RATE_VALUE_COLUMNS }, { colspan: RATE_UNIT_COLUMNS }]}
            >
              <Input
                type="number"
                inputMode="numeric"
                ariaLabel="Rate value"
                value={values.rateValue}
                onChange={({ detail }) => onChange({ rateValue: detail.value })}
              />
              <Select
                ariaLabel="Rate unit"
                selectedOption={selectedUnit ?? null}
                options={RATE_UNIT_OPTIONS}
                onChange={({ detail }) =>
                  onChange({ rateUnit: (detail.selectedOption.value ?? 'minutes') as RateUnit })
                }
              />
            </Grid>
          </FormField>
        ) : (
          <FormField
            label="Cron expression"
            constraintText="Exactly one of Day of month and Day of the week must be ?."
            errorText={errors.cron}
            stretch
          >
            <ColumnLayout columns={CRON_FIELDS.length}>
              {CRON_FIELDS.map(({ field, label }) => (
                <FormField key={field} label={label}>
                  <Input
                    value={values.cron[field]}
                    onChange={({ detail }) => changeCron(field, detail.value)}
                  />
                </FormField>
              ))}
            </ColumnLayout>
          </FormField>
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
    </Container>
  );
}
