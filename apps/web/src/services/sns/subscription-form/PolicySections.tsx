import ExpandableSection from '@cloudscape-design/components/expandable-section';
import FormField from '@cloudscape-design/components/form-field';
import Grid from '@cloudscape-design/components/grid';
import RadioGroup from '@cloudscape-design/components/radio-group';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Toggle from '@cloudscape-design/components/toggle';

import type { QueueSummary } from '../../../api/types';
import { InfoLink } from '../../../components/InfoLink';
import { JsonEditor } from '../../../components/JsonEditor';
import type { FilterPolicyScope } from '../sns-types';
import type { SubscriptionFormErrors, SubscriptionFormValues } from './subscription-form-model';

const HALF_WIDTH_COLUMNS = [{ colspan: { default: 12, s: 6 } }, { colspan: { default: 12, s: 6 } }];
const FILTER_POLICY_EDITOR_HEIGHT_PX = 200;

const FILTER_POLICY_SCOPE_ITEMS: { value: FilterPolicyScope; label: string }[] = [
  { value: 'MessageAttributes', label: 'Message attributes' },
  { value: 'MessageBody', label: 'Message body' },
];

interface PolicySectionProps {
  values: SubscriptionFormValues;
  errors: SubscriptionFormErrors;
  /** Edit opens the sections so the saved settings are visible. */
  defaultExpanded: boolean;
  onChange: (changes: Partial<SubscriptionFormValues>) => void;
}

function OptionalHeader({ text }: { text: string }) {
  return (
    <>
      {text} - <i>optional</i>
    </>
  );
}

export function FilterPolicySection({
  values,
  errors,
  defaultExpanded,
  onChange,
}: PolicySectionProps) {
  return (
    <ExpandableSection
      variant="container"
      defaultExpanded={defaultExpanded}
      headerText={<OptionalHeader text="Subscription filter policy" />}
      headerInfo={<InfoLink topic="Subscription filter policy" />}
      headerDescription="This policy filters the messages that a subscriber receives."
    >
      <SpaceBetween size="l">
        <Toggle
          checked={values.filterPolicyEnabled}
          onChange={({ detail }) => onChange({ filterPolicyEnabled: detail.checked })}
        >
          Subscription filter policy
        </Toggle>
        {values.filterPolicyEnabled && (
          <SpaceBetween size="l">
            <FormField label="Filter policy scope">
              <RadioGroup
                ariaLabel="Filter policy scope"
                value={values.filterPolicyScope}
                items={FILTER_POLICY_SCOPE_ITEMS}
                onChange={({ detail }) =>
                  onChange({ filterPolicyScope: detail.value as FilterPolicyScope })
                }
              />
            </FormField>
            <FormField
              label="JSON editor"
              description="Enter the filter policy as a JSON object."
              stretch
            >
              <JsonEditor
                ariaLabel="Subscription filter policy JSON"
                value={values.filterPolicy}
                height={FILTER_POLICY_EDITOR_HEIGHT_PX}
                errorText={errors.filterPolicy}
                onChange={(filterPolicy) => onChange({ filterPolicy })}
              />
            </FormField>
          </SpaceBetween>
        )}
      </SpaceBetween>
    </ExpandableSection>
  );
}

export function RedrivePolicySection({
  values,
  errors,
  defaultExpanded,
  queues,
  onChange,
}: PolicySectionProps & { queues: QueueSummary[] }) {
  const queueOptions = queues.map((queue) => ({ value: queue.arn, label: queue.arn }));
  const selectedQueue =
    queueOptions.find((option) => option.value === values.deadLetterQueueArn) ??
    (values.deadLetterQueueArn
      ? { value: values.deadLetterQueueArn, label: values.deadLetterQueueArn }
      : null);

  return (
    <ExpandableSection
      variant="container"
      defaultExpanded={defaultExpanded}
      headerText={<OptionalHeader text="Redrive policy (dead-letter queue)" />}
      headerInfo={<InfoLink topic="Redrive policy (dead-letter queue)" />}
      headerDescription="Send undeliverable messages to a dead-letter queue."
    >
      <Grid gridDefinition={HALF_WIDTH_COLUMNS}>
        <SpaceBetween size="l">
          <Toggle
            checked={values.redrivePolicyEnabled}
            onChange={({ detail }) => onChange({ redrivePolicyEnabled: detail.checked })}
          >
            Redrive policy (dead-letter queue)
          </Toggle>
          {values.redrivePolicyEnabled && (
            <FormField
              label="Dead-letter queue"
              description="An Amazon SQS queue that receives the messages SNS cannot deliver."
              errorText={errors.deadLetterQueueArn}
            >
              <Select
                ariaLabel="Dead-letter queue"
                placeholder="Choose a queue"
                filteringType="auto"
                empty="No queues found"
                selectedOption={selectedQueue}
                options={queueOptions}
                onChange={({ detail }) =>
                  onChange({ deadLetterQueueArn: detail.selectedOption.value ?? '' })
                }
              />
            </FormField>
          )}
        </SpaceBetween>
        <div />
      </Grid>
    </ExpandableSection>
  );
}
