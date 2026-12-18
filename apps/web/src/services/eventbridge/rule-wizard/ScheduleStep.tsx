import Box from '@cloudscape-design/components/box';
import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import RadioGroup from '@cloudscape-design/components/radio-group';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { CronField, RateField } from '../schedule-expression/ScheduleExpressionFields';
import {
  buildScheduleExpression,
  type RuleWizardValues,
  type ScheduleErrors,
  type ScheduleMode,
} from './rule-wizard-model';

interface ScheduleStepProps {
  values: RuleWizardValues;
  errors: ScheduleErrors;
  onChange: (changes: Partial<RuleWizardValues>) => void;
}

export function ScheduleStep({ values, errors, onChange }: ScheduleStepProps) {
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
          <RateField
            rate={{ value: values.rateValue, unit: values.rateUnit }}
            errorText={errors.rateValue}
            onChange={({ value, unit }) => onChange({ rateValue: value, rateUnit: unit })}
          />
        ) : (
          <CronField
            cron={values.cron}
            errorText={errors.cron}
            onChange={(cron) => onChange({ cron })}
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
    </Container>
  );
}
