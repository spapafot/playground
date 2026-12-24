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
import { isSameValue } from '../../../../../utils/changed-fields';
import { useSaveSubscriptionFilter } from './log-settings-queries';
import type { SubscriptionFilter } from './log-settings-types';
import {
  ARN_PLACEHOLDERS,
  DESTINATION_LABELS,
  draftFromFilter,
  type SubscriptionDestinationKind,
  type SubscriptionFilterDraft,
  type SubscriptionFilterErrors,
  subscriptionFilterErrors,
  toCreateSubscriptionFilterInput,
} from './subscription-filter-form';

const LOGS_PRINCIPAL = 'logs.amazonaws.com';
const FILTER_EXISTS_CODE = 'ResourceAlreadyExistsException';
/** The API's name for a taken new role name; its message says what to do. */
const ROLE_NAME_TAKEN_CODE = 'RoleNameTakenException';

interface CreateSubscriptionFilterModalProps {
  logGroupName: string;
  kind: SubscriptionDestinationKind;
  /** The filter to edit; without it the dialog creates one. */
  filter?: SubscriptionFilter;
  onDismiss: () => void;
}

/**
 * Built without a capture: the console's create and edit pages for each destination, as one
 * dialog. Editing keeps the name and the destination type, as the console does.
 */
export function CreateSubscriptionFilterModal({
  logGroupName,
  kind,
  filter,
  onDismiss,
}: CreateSubscriptionFilterModalProps) {
  const { notify } = useNotifications();
  // A refetch while the dialog is open changes neither the fields nor what they are compared with
  const [opened] = useState(filter);
  const save = useSaveSubscriptionFilter(logGroupName, opened);
  const [defaultRoleName] = useState(() => suggestRoleName('CWLtoKinesisRole'));
  const [initialDraft] = useState<SubscriptionFilterDraft>(() => {
    const defaultRole = { mode: 'new' as const, roleName: defaultRoleName };
    if (filter) return draftFromFilter(filter, defaultRole);
    return {
      name: '',
      filterPattern: '',
      destinationArn: '',
      role: defaultRole,
      distribution: 'ByLogStream',
    };
  });
  const [draft, setDraft] = useState(initialDraft);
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
    if (opened && isSameValue(draft, initialDraft)) {
      onDismiss();
      return;
    }
    save.mutate(toCreateSubscriptionFilterInput(kind, draft), {
      onSuccess: (saved) => {
        const action = filter ? 'saved' : 'created';
        notify({ type: 'success', content: `Subscription filter ${saved.name} was ${action}.` });
        onDismiss();
      },
      onError: (error) => {
        if (error.code === FILTER_EXISTS_CODE) {
          setErrors({ name: 'A subscription filter with this name already exists.' });
        } else if (error.code === ROLE_NAME_TAKEN_CODE) {
          setErrors({ role: error.message });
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
      header={`${filter ? 'Edit' : 'Create'} ${label} subscription filter`}
      closeAriaLabel="Close modal"
      onDismiss={onDismiss}
      footer={
        <Box float="right">
          <SpaceBetween direction="horizontal" size="xs">
            <Button onClick={onDismiss}>Cancel</Button>
            <Button variant="primary" loading={save.isPending} onClick={submit}>
              {filter ? 'Save changes' : 'Start streaming'}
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
              onChange={(destinationArn) => change({ destinationArn })}
            />
          ) : (
            <FormField
              label={kind === 'kinesis' ? 'Kinesis data stream ARN' : 'Firehose stream ARN'}
              errorText={errors.destinationArn}
            >
              <Input
                value={draft.destinationArn}
                placeholder={ARN_PLACEHOLDERS[kind]}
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
            <Input
              value={draft.name}
              disabled={filter !== undefined}
              onChange={({ detail }) => change({ name: detail.value })}
            />
          </FormField>
        </SpaceBetween>
      </Form>
    </Modal>
  );
}
