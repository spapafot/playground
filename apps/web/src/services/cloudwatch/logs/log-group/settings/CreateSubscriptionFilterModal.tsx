import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Form from '@cloudscape-design/components/form';
import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import Modal from '@cloudscape-design/components/modal';
import RadioGroup from '@cloudscape-design/components/radio-group';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import { LambdaFunctionField } from '../../../../../components/LambdaFunctionField';
import { ServiceRoleField } from '../../../../../components/ServiceRoleField';
import { suggestRoleName } from '../../../../../components/service-role';
import { useNotifications } from '../../../../../shell/notifications';
import { useCreateSubscriptionFilter } from './log-settings-queries';
import {
  DESTINATION_LABELS,
  type SubscriptionDestinationKind,
  type SubscriptionFilterDraft,
  type SubscriptionFilterErrors,
  subscriptionFilterErrors,
  toCreateSubscriptionFilterInput,
} from './subscription-filter-form';

const LOGS_PRINCIPAL = 'logs.amazonaws.com';
const FILTER_EXISTS_CODE = 'ResourceAlreadyExistsException';
const ROLE_EXISTS_CODE = 'EntityAlreadyExistsException';

interface CreateSubscriptionFilterModalProps {
  logGroupName: string;
  kind: SubscriptionDestinationKind;
  onDismiss: () => void;
}

/** Built without a capture: the console's create pages for each destination, as one dialog. */
export function CreateSubscriptionFilterModal({
  logGroupName,
  kind,
  onDismiss,
}: CreateSubscriptionFilterModalProps) {
  const { notify } = useNotifications();
  const create = useCreateSubscriptionFilter(logGroupName);
  const [defaultRoleName] = useState(() => suggestRoleName('CWLtoKinesisRole'));
  const [draft, setDraft] = useState<SubscriptionFilterDraft>({
    name: '',
    filterPattern: '',
    destinationArn: '',
    role: { mode: 'new', roleName: defaultRoleName },
    distribution: 'ByLogStream',
  });
  const [errors, setErrors] = useState<SubscriptionFilterErrors>({});
  const [formError, setFormError] = useState<string | undefined>();
  const label = DESTINATION_LABELS[kind];

  function change(changes: Partial<SubscriptionFilterDraft>): void {
    setDraft((current) => ({ ...current, ...changes }));
  }

  function submit(): void {
    const found = subscriptionFilterErrors(kind, draft);
    setErrors(found);
    if (Object.keys(found).length > 0) return;
    setFormError(undefined);
    create.mutate(toCreateSubscriptionFilterInput(kind, draft), {
      onSuccess: (filter) => {
        notify({ type: 'success', content: `Subscription filter ${filter.name} was created.` });
        onDismiss();
      },
      onError: (error) => {
        if (error.code === FILTER_EXISTS_CODE) {
          setErrors({ name: 'A subscription filter with this name already exists.' });
        } else if (error.code === ROLE_EXISTS_CODE) {
          setErrors({ role: 'A role with this name already exists. Enter another name.' });
        } else {
          setFormError(error.message);
        }
      },
    });
  }

  return (
    <Modal
      visible
      size="large"
      header={`Create ${label} subscription filter`}
      closeAriaLabel="Close modal"
      onDismiss={onDismiss}
      footer={
        <Box float="right">
          <SpaceBetween direction="horizontal" size="xs">
            <Button onClick={onDismiss}>Cancel</Button>
            <Button variant="primary" loading={create.isPending} onClick={submit}>
              Start streaming
            </Button>
          </SpaceBetween>
        </Box>
      }
    >
      <Form errorText={formError}>
        <SpaceBetween size="l">
          {kind === 'lambda' ? (
            <LambdaFunctionField
              value={draft.destinationArn}
              valueAs="arn"
              errorText={errors.destinationArn}
              description="The function CloudWatch Logs sends the matching log events to. Playground lets CloudWatch Logs invoke it."
              placeholder="Enter function ARN"
              onChange={(destinationArn) => change({ destinationArn })}
            />
          ) : (
            <FormField
              label={kind === 'kinesis' ? 'Kinesis data stream ARN' : 'Firehose stream ARN'}
              errorText={errors.destinationArn}
            >
              <Input
                value={draft.destinationArn}
                placeholder={
                  kind === 'kinesis'
                    ? 'arn:aws:kinesis:<region>:<account id>:stream/<name>'
                    : 'arn:aws:firehose:<region>:<account id>:deliverystream/<name>'
                }
                onChange={({ detail }) => change({ destinationArn: detail.value })}
              />
            </FormField>
          )}
          {kind !== 'lambda' && (
            <ServiceRoleField
              value={draft.role}
              defaultRoleName={defaultRoleName}
              errorText={errors.role}
              serviceId="cloudwatch"
              servicePrincipal={LOGS_PRINCIPAL}
              onChange={(role) => change({ role })}
            />
          )}
          {kind === 'kinesis' && (
            <FormField label="Distribution method">
              <RadioGroup
                value={draft.distribution}
                items={[
                  { value: 'ByLogStream', label: 'By log stream' },
                  { value: 'Random', label: 'Random' },
                ]}
                onChange={({ detail }) =>
                  change({ distribution: detail.value as SubscriptionFilterDraft['distribution'] })
                }
              />
            </FormField>
          )}
          <FormField
            label="Subscription filter pattern"
            description="Leave it empty to send every log event."
          >
            <Input
              value={draft.filterPattern}
              onChange={({ detail }) => change({ filterPattern: detail.value })}
            />
          </FormField>
          <FormField label="Subscription filter name" errorText={errors.name}>
            <Input value={draft.name} onChange={({ detail }) => change({ name: detail.value })} />
          </FormField>
        </SpaceBetween>
      </Form>
    </Modal>
  );
}
