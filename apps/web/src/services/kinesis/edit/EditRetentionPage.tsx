import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import RadioGroup from '@cloudscape-design/components/radio-group';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { AmountWithUnitField } from '../../../components/AmountWithUnitField';
import { InfoLink } from '../../../components/InfoLink';
import { formatRetentionInFull } from '../kinesis-format';
import { EditStreamPage } from './EditStreamPage';
import {
  CUSTOM_RETENTION,
  findRetentionError,
  RETENTION_DAYS,
  type RetentionValues,
  toRetentionHours,
  toRetentionValues,
} from './retention-values';
import { type SettingDefinition, SettingForm } from './SettingForm';

const DEFINITION: SettingDefinition<'retention-period', RetentionValues> = {
  setting: 'retention-period',
  label: 'data retention period',
  title: (name) => `Edit data retention period for ${name}`,
  info: <InfoLink topic="Data retention" />,
  read: (stream) => stream.retentionHours,
  toValues: toRetentionValues,
  toSetting: (values) => toRetentionHours(values) ?? 0,
  findError: findRetentionError,
  describe: (values) => {
    const hours = toRetentionHours(values);
    return { 'Data retention period': hours === null ? '' : formatRetentionInFull(hours) };
  },
};

const CHOICES = [
  ...RETENTION_DAYS.map((days) => ({
    value: String(days),
    label: `${days} day${days === 1 ? '' : 's'}`,
  })),
  { value: CUSTOM_RETENTION, label: 'Custom retention period (in days or hours)' },
];

export function EditRetentionPage() {
  return (
    <EditStreamPage>
      {(openedWith) => (
        <SettingForm openedWith={openedWith} definition={DEFINITION}>
          {({ values, change, errorText }) => (
            <Container
              header={
                <Header
                  variant="h2"
                  description="Amazon Kinesis Data Streams stores your data for 1 Day (24 hours) by default. You have the option to store your data beyond 1 day up to 365 days."
                >
                  Data retention period
                </Header>
              }
            >
              <SpaceBetween size="m">
                <FormField label="Data retention period">
                  <RadioGroup
                    value={values.choice}
                    items={CHOICES}
                    onChange={({ detail }) => change({ choice: detail.value })}
                  />
                </FormField>
                {values.choice === CUSTOM_RETENTION && (
                  <AmountWithUnitField
                    label="Custom retention period"
                    constraintText="From 24 hours (1 day) to 8760 hours (365 days)."
                    errorText={errorText}
                    amount={values.amount}
                    onAmountChange={(amount) => change({ amount })}
                    unit={{
                      value: values.unit,
                      options: ['days', 'hours'],
                      onChange: (unit) => change({ unit }),
                    }}
                  />
                )}
              </SpaceBetween>
            </Container>
          )}
        </SettingForm>
      )}
    </EditStreamPage>
  );
}
