import Checkbox from '@cloudscape-design/components/checkbox';
import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Grid from '@cloudscape-design/components/grid';
import Header from '@cloudscape-design/components/header';

import { AmountWithUnitField } from '../../../components/AmountWithUnitField';
import { InfoLink } from '../../../components/InfoLink';
import {
  CONSTRAINTS,
  DELIVERY_DELAY_UNITS,
  RETENTION_PERIOD_UNITS,
  VISIBILITY_TIMEOUT_UNITS,
} from './queue-form-model';
import type { QueueFormSectionProps } from './queue-form-types';

// The console lays the fields out left, right, left, right with a gap column between them.
const LEFT_COLUMN = { colspan: { default: 12, xs: 5 } };
const RIGHT_COLUMN = { colspan: { default: 12, xs: 5 }, offset: { xs: 2 } };

export function ConfigurationSection({ values, errors, onChange }: QueueFormSectionProps) {
  const isFifo = values.type === 'FIFO';
  const fields = [
    <AmountWithUnitField
      key="visibilityTimeout"
      label="Visibility timeout"
      info={<InfoLink topic="Visibility timeout" />}
      constraintText={CONSTRAINTS.visibilityTimeout}
      errorText={errors.visibilityTimeout}
      amount={values.visibilityTimeout.amount}
      onAmountChange={(amount) =>
        onChange({ visibilityTimeout: { ...values.visibilityTimeout, amount } })
      }
      unit={{
        value: values.visibilityTimeout.unit,
        options: VISIBILITY_TIMEOUT_UNITS,
        onChange: (unit) => onChange({ visibilityTimeout: { ...values.visibilityTimeout, unit } }),
      }}
    />,
    <AmountWithUnitField
      key="messageRetentionPeriod"
      label="Message retention period"
      info={<InfoLink topic="Message retention period" />}
      constraintText={CONSTRAINTS.messageRetentionPeriod}
      errorText={errors.messageRetentionPeriod}
      amount={values.messageRetentionPeriod.amount}
      onAmountChange={(amount) =>
        onChange({ messageRetentionPeriod: { ...values.messageRetentionPeriod, amount } })
      }
      unit={{
        value: values.messageRetentionPeriod.unit,
        options: RETENTION_PERIOD_UNITS,
        onChange: (unit) =>
          onChange({ messageRetentionPeriod: { ...values.messageRetentionPeriod, unit } }),
      }}
    />,
    <AmountWithUnitField
      key="deliveryDelay"
      label="Delivery delay"
      info={<InfoLink topic="Delivery delay" />}
      constraintText={CONSTRAINTS.deliveryDelay}
      errorText={errors.deliveryDelay}
      amount={values.deliveryDelay.amount}
      onAmountChange={(amount) => onChange({ deliveryDelay: { ...values.deliveryDelay, amount } })}
      unit={{
        value: values.deliveryDelay.unit,
        options: DELIVERY_DELAY_UNITS,
        onChange: (unit) => onChange({ deliveryDelay: { ...values.deliveryDelay, unit } }),
      }}
    />,
    <AmountWithUnitField
      key="maximumMessageSize"
      label="Maximum message size"
      info={<InfoLink topic="Maximum message size" />}
      constraintText={CONSTRAINTS.maximumMessageSize}
      errorText={errors.maximumMessageSize}
      amount={values.maximumMessageSizeKib}
      onAmountChange={(amount) => onChange({ maximumMessageSizeKib: amount })}
      unit="KiB"
    />,
    <AmountWithUnitField
      key="receiveMessageWaitTime"
      label="Receive message wait time"
      info={<InfoLink topic="Receive message wait time" />}
      constraintText={CONSTRAINTS.receiveMessageWaitTime}
      errorText={errors.receiveMessageWaitTime}
      amount={values.receiveMessageWaitTimeSeconds}
      onAmountChange={(amount) => onChange({ receiveMessageWaitTimeSeconds: amount })}
      unit="Seconds"
    />,
  ];

  if (isFifo) {
    fields.push(
      <FormField key="contentBasedDeduplication" label="Content-based deduplication" stretch>
        <Checkbox
          checked={values.contentBasedDeduplication}
          description={
            'Amazon SQS uses the message body to generate the deduplication ID, so senders ' +
            'do not have to provide one.'
          }
          onChange={({ detail }) => onChange({ contentBasedDeduplication: detail.checked })}
        >
          Enable content-based deduplication
        </Checkbox>
      </FormField>,
    );
  }

  return (
    <Container
      header={
        <Header
          variant="h2"
          info={<InfoLink topic="Configuration" />}
          description={
            'Set the maximum message size, visibility to other consumers, and message ' +
            'retention.'
          }
        >
          Configuration
        </Header>
      }
    >
      <Grid
        gridDefinition={fields.map((_field, index) =>
          index % 2 === 0 ? LEFT_COLUMN : RIGHT_COLUMN,
        )}
      >
        {fields}
      </Grid>
    </Container>
  );
}
