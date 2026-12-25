import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Multiselect from '@cloudscape-design/components/multiselect';
import RadioGroup from '@cloudscape-design/components/radio-group';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import type { QueueSummary } from '../../../api/types';
import { InfoLink } from '../../../components/InfoLink';
import { MAX_REDRIVE_SOURCE_QUEUES, type RedrivePermission } from './queue-form-model';
import type { QueueFormSectionProps } from './queue-form-types';
import { DISABLED, ENABLED, ENABLED_DISABLED_ITEMS } from './radio-options';

const ENABLE_LABEL = 'Select which source queues can use this queue as the dead-letter queue.';

const PERMISSION_ITEMS = [
  {
    value: 'allowAll',
    label: 'Allow all',
    description: 'All source queues can use this queue as the dead-letter queue.',
  },
  {
    value: 'byQueue',
    label: 'By queue',
    description:
      `Only the source queues you choose (up to ${MAX_REDRIVE_SOURCE_QUEUES}) can use ` +
      'this queue.',
  },
  {
    value: 'denyAll',
    label: 'Deny all',
    description: 'No source queue can use this queue as the dead-letter queue.',
  },
];

export function RedriveAllowPolicySection({
  values,
  errors,
  candidateQueues,
  onChange,
}: QueueFormSectionProps & { candidateQueues: QueueSummary[] }) {
  // Kept for as long as the form is open, so that a queue taken out by mistake can be put back
  const [openedArns] = useState(values.redriveSourceQueueArns);
  const listedOptions = candidateQueues.map((queue) => ({
    value: queue.arn,
    label: queue.name,
    description: queue.arn,
  }));
  // The policy can name a queue of another account, or one that is deleted or not created yet
  const unlistedOptions = openedArns
    .filter((arn) => !candidateQueues.some((queue) => queue.arn === arn))
    .map((arn) => ({ value: arn, label: arn }));
  const sourceQueueOptions = [...listedOptions, ...unlistedOptions];

  return (
    <Container
      header={
        <Header
          variant="h2"
          info={<InfoLink topic="Redrive allow policy" />}
          description="Identify which source queues can use this queue as the dead-letter queue."
        >
          Redrive allow policy - <i>Optional</i>
        </Header>
      }
    >
      <SpaceBetween size="l">
        <FormField label={ENABLE_LABEL} stretch>
          <RadioGroup
            ariaLabel={ENABLE_LABEL}
            value={values.redriveAllowEnabled ? ENABLED : DISABLED}
            items={ENABLED_DISABLED_ITEMS}
            onChange={({ detail }) => onChange({ redriveAllowEnabled: detail.value === ENABLED })}
          />
        </FormField>
        {values.redriveAllowEnabled && (
          <FormField label="Redrive permission">
            <RadioGroup
              ariaLabel="Redrive permission"
              value={values.redrivePermission}
              items={PERMISSION_ITEMS}
              onChange={({ detail }) =>
                onChange({ redrivePermission: detail.value as RedrivePermission })
              }
            />
          </FormField>
        )}
        {values.redriveAllowEnabled && values.redrivePermission === 'byQueue' && (
          <FormField label="Source queues" errorText={errors.redriveSourceQueueArns}>
            <Multiselect
              placeholder="Choose source queues"
              empty="No queues"
              selectedOptions={sourceQueueOptions.filter((option) =>
                values.redriveSourceQueueArns.includes(option.value),
              )}
              options={sourceQueueOptions}
              onChange={({ detail }) =>
                onChange({
                  redriveSourceQueueArns: detail.selectedOptions.flatMap((option) =>
                    option.value ? [option.value] : [],
                  ),
                })
              }
            />
          </FormField>
        )}
      </SpaceBetween>
    </Container>
  );
}
