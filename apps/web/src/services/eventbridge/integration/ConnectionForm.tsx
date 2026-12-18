import Alert from '@cloudscape-design/components/alert';
import Container from '@cloudscape-design/components/container';
import Form from '@cloudscape-design/components/form';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { type FormEvent, useState } from 'react';

import { FormActions } from '../../../components/FormActions';
import { CustomKeyField } from '../components/CustomKeyField';
import { AuthorizationFields } from './AuthorizationFields';
import {
  type ConnectionFormErrors,
  type ConnectionFormValues,
  hasFormErrors,
  validateConnectionForm,
} from './connection-form-model';
import { ConnectionNameFields } from './ConnectionNameFields';

const NO_ERRORS: ConnectionFormErrors = {};
const SECRET_PLACEHOLDER = 'Unchanged';

interface ConnectionFormProps {
  initialValues: ConnectionFormValues;
  /** True on Edit connection, where the name is fixed and secrets start empty. */
  isEdit: boolean;
  isSaving: boolean;
  onSubmit: (values: ConnectionFormValues) => void;
  onCancel: () => void;
}

/** Built without a capture. Create connection and Edit connection. */
export function ConnectionForm({
  initialValues,
  isEdit,
  isSaving,
  onSubmit,
  onCancel,
}: ConnectionFormProps) {
  const [values, setValues] = useState(initialValues);
  // Errors stay hidden until the first submit, then follow every edit
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const initial = isEdit ? initialValues : null;
  const errors = hasSubmitted ? validateConnectionForm(values, initial) : NO_ERRORS;

  function change(changes: Partial<ConnectionFormValues>): void {
    setValues((current) => ({ ...current, ...changes }));
  }

  function submit(event: FormEvent): void {
    event.preventDefault();
    setHasSubmitted(true);
    if (!hasFormErrors(validateConnectionForm(values, initial))) onSubmit(values);
  }

  return (
    <form onSubmit={submit} noValidate>
      <Form
        header={<Header variant="h1">{isEdit ? 'Edit connection' : 'Create connection'}</Header>}
        actions={
          <FormActions
            submitLabel={isEdit ? 'Save changes' : 'Create connection'}
            isSubmitting={isSaving}
            onCancel={onCancel}
          />
        }
      >
        <SpaceBetween size="l">
          <Container header={<Header variant="h2">Connection details</Header>}>
            <ConnectionNameFields
              values={values}
              errors={errors}
              isNameFixed={isEdit}
              onChange={change}
            />
          </Container>
          <Container
            header={
              <Header
                variant="h2"
                description="How EventBridge authorizes the requests to the API destinations of this connection."
              >
                Configure authorization
              </Header>
            }
          >
            <SpaceBetween size="l">
              {isEdit && (
                <Alert type="info">
                  EventBridge does not return secret values. To change the authorization or the
                  parameters, enter every secret value again.
                </Alert>
              )}
              <AuthorizationFields
                values={values}
                errors={errors}
                secretPlaceholder={isEdit ? SECRET_PLACEHOLDER : undefined}
                onChange={change}
              />
            </SpaceBetween>
          </Container>
          <Container
            header={
              <Header
                variant="h2"
                description="EventBridge keeps the authorization in a Secrets Manager secret encrypted with this key."
              >
                Encryption
              </Header>
            }
          >
            <CustomKeyField
              usesCustomKey={values.usesCustomKey}
              value={values.kmsKeyIdentifier}
              errorText={errors.kmsKey}
              onUsesCustomKeyChange={(usesCustomKey) => change({ usesCustomKey })}
              onChange={(kmsKeyIdentifier) => change({ kmsKeyIdentifier })}
            />
          </Container>
        </SpaceBetween>
      </Form>
    </form>
  );
}
