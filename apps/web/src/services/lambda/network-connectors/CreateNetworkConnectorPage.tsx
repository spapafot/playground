import Container from '@cloudscape-design/components/container';
import Form from '@cloudscape-design/components/form';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import RadioGroup from '@cloudscape-design/components/radio-group';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';

import { FormActions } from '../../../components/FormActions';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { ExecutionRolePicker } from '../components/ExecutionRolePicker';
import { lambdaPaths } from '../lambda-paths';
import {
  hasErrors,
  NEW_CONNECTOR,
  toCreateInput,
  validateConnector,
  type ConnectorDraft,
} from './connector-form';
import { ConnectorSettingsFields } from './ConnectorSettingsFields';
import { useCreateNetworkConnector } from './network-connectors-api';

const ROLE_OPTIONS = [
  {
    value: 'create',
    label: 'Create a new role',
    description: 'Lambda can manage the network interfaces of this connector with the new role.',
  },
  { value: 'existing', label: 'Use an existing role' },
];

export function CreateNetworkConnectorPage() {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const createConnector = useCreateNetworkConnector();
  const [draft, setDraft] = useState(NEW_CONNECTOR);
  const [isSubmitted, setIsSubmitted] = useState(false);
  const errors = validateConnector(draft);
  const shownErrors = isSubmitted ? errors : {};
  const change = (changes: Partial<ConnectorDraft>) =>
    setDraft((current) => ({ ...current, ...changes }));

  function submit(event: FormEvent): void {
    event.preventDefault();
    setIsSubmitted(true);
    if (hasErrors(errors)) return;
    createConnector.mutate(toCreateInput(draft), {
      onSuccess: () => {
        notify({ type: 'success', content: `The network connector ${draft.name} was created.` });
        navigate(lambdaPaths.networkConnector(draft.name));
      },
      onError: (error) => reportError(error, 'Failed to create the network connector'),
    });
  }

  return (
    <form onSubmit={submit}>
      <Form
        header={
          <Header
            variant="h1"
            description="Send the outbound traffic of MicroVMs and Web Functions through your VPC."
          >
            Create network connector
          </Header>
        }
        actions={
          <FormActions
            submitLabel="Create network connector"
            isSubmitting={createConnector.isPending}
            onCancel={() => navigate(lambdaPaths.networkConnectors)}
          />
        }
      >
        <SpaceBetween size="l">
          <Container header={<Header variant="h2">Network connector settings</Header>}>
            <SpaceBetween size="l">
              <FormField
                label="Name"
                constraintText="Up to 64 letters, numbers, hyphens and underscores."
                errorText={shownErrors.name}
              >
                <Input
                  value={draft.name}
                  ariaLabel="Name"
                  onChange={({ detail }) => change({ name: detail.value })}
                />
              </FormField>
              <ConnectorSettingsFields value={draft} errors={shownErrors} onChange={change} />
            </SpaceBetween>
          </Container>
          <Container header={<Header variant="h2">Permissions</Header>}>
            <SpaceBetween size="l">
              <FormField
                label="Network connector operator role"
                description="Lambda assumes this role to create and delete network interfaces in your VPC."
              >
                <RadioGroup
                  ariaLabel="Network connector operator role"
                  value={draft.usesExistingRole ? 'existing' : 'create'}
                  items={ROLE_OPTIONS}
                  onChange={({ detail }) =>
                    change({ usesExistingRole: detail.value === 'existing' })
                  }
                />
              </FormField>
              {draft.usesExistingRole && (
                <ExecutionRolePicker
                  roleArn={draft.roleArn}
                  onChange={(roleArn) => change({ roleArn })}
                  errorText={shownErrors.roleArn}
                  description="The role must trust Lambda and allow it to manage network interfaces."
                />
              )}
            </SpaceBetween>
          </Container>
        </SpaceBetween>
      </Form>
    </form>
  );
}
