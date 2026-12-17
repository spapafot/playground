import Checkbox from '@cloudscape-design/components/checkbox';
import ExpandableSection from '@cloudscape-design/components/expandable-section';
import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import RadioGroup from '@cloudscape-design/components/radio-group';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { InfoLink } from '../../../components/InfoLink';
import type { LoggingProtocol } from '../sns-types';
import { OptionalHeading } from '../topic-form/OptionalHeading';
import type { TopicFormSectionProps } from '../topic-form/topic-form-types';
import {
  type DeliveryLoggingValues,
  LOGGING_PROTOCOL_LABELS,
  LOGGING_PROTOCOLS_BY_TYPE,
  type LoggingRoleMode,
} from './delivery-logging-model';
import { LoggingRoleField } from './LoggingRoleField';

/** The fields behind the protocols are built without a capture. */
export function DeliveryLoggingSection({ mode, values, errors, onChange }: TopicFormSectionProps) {
  const { deliveryLogging } = values;
  const protocols = LOGGING_PROTOCOLS_BY_TYPE[values.type];
  const isLogging = protocols.some((protocol) => deliveryLogging.protocols.includes(protocol));

  function change(changes: Partial<DeliveryLoggingValues>): void {
    onChange({ deliveryLogging: { ...deliveryLogging, ...changes } });
  }

  function toggleProtocol(protocol: LoggingProtocol, isChecked: boolean): void {
    const others = deliveryLogging.protocols.filter((existing) => existing !== protocol);
    change({ protocols: isChecked ? [...others, protocol] : others });
  }

  return (
    <ExpandableSection
      variant="container"
      headingTagOverride="h2"
      defaultExpanded={mode === 'edit'}
      headerText={<OptionalHeading text="Message delivery status logging" />}
      headerInfo={<InfoLink topic="Message delivery status logging" />}
      headerDescription="These settings configure the logging of message delivery status to CloudWatch Logs."
    >
      <SpaceBetween size="l">
        <FormField label="Choose protocols for log delivery status">
          <SpaceBetween size="xs">
            {protocols.map((protocol) => (
              <Checkbox
                key={protocol}
                checked={deliveryLogging.protocols.includes(protocol)}
                onChange={({ detail }) => toggleProtocol(protocol, detail.checked)}
              >
                {LOGGING_PROTOCOL_LABELS[protocol]}
              </Checkbox>
            ))}
          </SpaceBetween>
        </FormField>
        {isLogging && (
          <SpaceBetween size="l">
            <FormField
              label="Success sample rate"
              description="The percentage of successful message deliveries to log."
              constraintText="A whole number from 0 to 100."
              errorText={errors.deliveryLogging.successSampleRate}
            >
              <Input
                value={deliveryLogging.successSampleRate}
                inputMode="numeric"
                onChange={({ detail }) => change({ successSampleRate: detail.value })}
              />
            </FormField>
            <FormField
              label="Service role"
              description="Amazon SNS needs permission to write to CloudWatch Logs."
            >
              <RadioGroup
                value={deliveryLogging.roleMode}
                items={[
                  {
                    value: 'new',
                    label: 'Create new service role',
                    description:
                      'Uses the roles SNSSuccessFeedback and SNSFailureFeedback, and creates ' +
                      'them when they do not exist.',
                  },
                  { value: 'existing', label: 'Use existing service role' },
                ]}
                onChange={({ detail }) => change({ roleMode: detail.value as LoggingRoleMode })}
              />
            </FormField>
            {deliveryLogging.roleMode === 'existing' && (
              <SpaceBetween size="l">
                <LoggingRoleField
                  label="IAM role for successful deliveries"
                  description="Leave empty to log only failed deliveries."
                  value={deliveryLogging.successRoleArn}
                  errorText={errors.deliveryLogging.successRoleArn}
                  onChange={(successRoleArn) => change({ successRoleArn })}
                />
                <LoggingRoleField
                  label="IAM role for failed deliveries"
                  description="Leave empty to log only successful deliveries."
                  value={deliveryLogging.failureRoleArn}
                  errorText={errors.deliveryLogging.failureRoleArn}
                  onChange={(failureRoleArn) => change({ failureRoleArn })}
                />
              </SpaceBetween>
            )}
          </SpaceBetween>
        )}
      </SpaceBetween>
    </ExpandableSection>
  );
}
