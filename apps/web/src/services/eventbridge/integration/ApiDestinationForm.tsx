import Container from '@cloudscape-design/components/container';
import Form from '@cloudscape-design/components/form';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import RadioGroup from '@cloudscape-design/components/radio-group';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Textarea from '@cloudscape-design/components/textarea';
import { type FormEvent, type ReactNode, useState } from 'react';

import { FormActions } from '../../../components/FormActions';
import { OptionalLabel } from '../components/OptionalLabel';
import {
  API_DESTINATION_NAME_CONSTRAINT,
  type ApiDestinationFormErrors,
  type ApiDestinationFormValues,
  type ConnectionChoice,
  hasApiDestinationFormErrors,
  RATE_LIMIT_CONSTRAINT,
  validateApiDestinationForm,
} from './api-destination-form-model';
import { AuthorizationFields } from './AuthorizationFields';
import type { ConnectionFormValues } from './connection-form-model';
import { ConnectionNameFields } from './ConnectionNameFields';
import { useConnections } from './integration-queries';
import { API_DESTINATION_HTTP_METHODS, type ApiDestinationHttpMethod } from './integration-types';

const NO_ERRORS: ApiDestinationFormErrors = {};
const DESCRIPTION_ROWS = 3;
const METHOD_OPTIONS = API_DESTINATION_HTTP_METHODS.map((method) => ({
  value: method,
  label: method,
}));

interface ApiDestinationFormProps {
  values: ApiDestinationFormValues;
  onChange: (changes: Partial<ApiDestinationFormValues>) => void;
  isEdit: boolean;
  isSaving: boolean;
  /** Shown above the buttons. */
  notice?: ReactNode;
  /** Called with values that passed the validation. */
  onSubmit: () => void;
  onCancel: () => void;
}

function ConnectionFields({
  values,
  errors,
  onChange,
}: {
  values: ApiDestinationFormValues;
  errors: ApiDestinationFormErrors;
  onChange: (changes: Partial<ApiDestinationFormValues>) => void;
}) {
  const connections = useConnections();
  const options = (connections.data ?? []).map(({ name, arn, state }) => ({
    value: arn,
    label: name,
    description: state === 'AUTHORIZED' ? undefined : 'Not authorized',
  }));
  const selected = options.find((option) => option.value === values.connectionArn) ?? null;
  const connectionErrors = errors.newConnection ?? {};

  function changeConnection(changes: Partial<ConnectionFormValues>): void {
    onChange({ newConnection: { ...values.newConnection, ...changes } });
  }

  return (
    <SpaceBetween size="l">
      <RadioGroup
        value={values.connectionChoice}
        ariaLabel="Connection"
        items={[
          { value: 'existing', label: 'Use an existing connection' },
          { value: 'new', label: 'Create a new connection' },
        ]}
        onChange={({ detail }) => onChange({ connectionChoice: detail.value as ConnectionChoice })}
      />
      {values.connectionChoice === 'existing' ? (
        <FormField label="Connection" errorText={errors.connectionArn}>
          <Select
            selectedOption={selected}
            options={options}
            statusType={connections.isPending ? 'loading' : 'finished'}
            loadingText="Loading connections"
            empty="No connections"
            placeholder="Choose a connection"
            onChange={({ detail }) =>
              onChange({ connectionArn: detail.selectedOption.value ?? '' })
            }
          />
        </FormField>
      ) : (
        <SpaceBetween size="l">
          <ConnectionNameFields
            values={values.newConnection}
            errors={connectionErrors}
            isNameFixed={false}
            onChange={changeConnection}
          />
          <AuthorizationFields
            values={values.newConnection}
            errors={connectionErrors}
            onChange={changeConnection}
          />
        </SpaceBetween>
      )}
    </SpaceBetween>
  );
}

/** Built without a capture. Create API destination and Edit API destination. */
export function ApiDestinationForm({
  values,
  onChange: change,
  isEdit,
  isSaving,
  notice,
  onSubmit,
  onCancel,
}: ApiDestinationFormProps) {
  // Errors stay hidden until the first submit, then follow every edit
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const errors = hasSubmitted ? validateApiDestinationForm(values, isEdit) : NO_ERRORS;

  function submit(event: FormEvent): void {
    event.preventDefault();
    setHasSubmitted(true);
    if (!hasApiDestinationFormErrors(validateApiDestinationForm(values, isEdit))) {
      onSubmit();
    }
  }

  return (
    <form onSubmit={submit} noValidate>
      <Form
        header={
          <Header variant="h1">{isEdit ? 'Edit API destination' : 'Create API destination'}</Header>
        }
        actions={
          <FormActions
            submitLabel={isEdit ? 'Save changes' : 'Create API destination'}
            isSubmitting={isSaving}
            onCancel={onCancel}
          />
        }
      >
        <SpaceBetween size="l">
          <Container header={<Header variant="h2">API destination detail</Header>}>
            <SpaceBetween size="l">
              <FormField
                label="Name"
                constraintText={isEdit ? undefined : API_DESTINATION_NAME_CONSTRAINT}
                errorText={errors.name}
              >
                <Input
                  value={values.name}
                  placeholder="Enter API destination name"
                  disabled={isEdit}
                  onChange={({ detail }) => change({ name: detail.value })}
                />
              </FormField>
              <FormField
                label={<OptionalLabel>Description</OptionalLabel>}
                errorText={errors.description}
              >
                <Textarea
                  value={values.description}
                  rows={DESCRIPTION_ROWS}
                  onChange={({ detail }) => change({ description: detail.value })}
                />
              </FormField>
              <FormField
                label="API destination endpoint"
                description='The URL that EventBridge sends events to. Each "*" in the path takes a path parameter of the target.'
                errorText={errors.endpoint}
              >
                <Input
                  value={values.endpoint}
                  type="url"
                  placeholder="https://example.com/orders/*"
                  onChange={({ detail }) => change({ endpoint: detail.value })}
                />
              </FormField>
              <FormField label="HTTP method">
                <Select
                  selectedOption={{ value: values.httpMethod, label: values.httpMethod }}
                  options={METHOD_OPTIONS}
                  onChange={({ detail }) =>
                    change({
                      httpMethod: detail.selectedOption.value as ApiDestinationHttpMethod,
                    })
                  }
                />
              </FormField>
              <FormField
                label={<OptionalLabel>Invocation rate limit per second</OptionalLabel>}
                description="Left empty, EventBridge sends up to 300 requests per second."
                constraintText={RATE_LIMIT_CONSTRAINT}
                errorText={errors.rateLimitPerSecond}
              >
                <Input
                  value={values.rateLimitPerSecond}
                  type="number"
                  inputMode="numeric"
                  onChange={({ detail }) => change({ rateLimitPerSecond: detail.value })}
                />
              </FormField>
            </SpaceBetween>
          </Container>
          <Container
            header={
              <Header
                variant="h2"
                description="The connection holds the authorization that each request carries."
              >
                Connection configuration
              </Header>
            }
          >
            <ConnectionFields values={values} errors={errors} onChange={change} />
          </Container>
          {notice}
        </SpaceBetween>
      </Form>
    </form>
  );
}
