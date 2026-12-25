import Alert from '@cloudscape-design/components/alert';
import Container from '@cloudscape-design/components/container';
import Form from '@cloudscape-design/components/form';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { type FormEvent, type ReactNode, useState } from 'react';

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
  values: ConnectionFormValues;
  /** What Edit connection opened with: there the name is fixed and secrets start empty. */
  opened: ConnectionFormValues | null;
  onChange: (changes: Partial<ConnectionFormValues>) => void;
  /** Shown above the fields. */
  notice?: ReactNode;
  isSaving: boolean;
  onSubmit: () => void;
  onCancel: () => void;
}

/** Built without a capture. Create connection and Edit connection. */
export function ConnectionForm({
  values,
  opened,
  onChange,
  notice,
  isSaving,
  onSubmit,
  onCancel,
}: ConnectionFormProps) {
  const isEdit = opened !== null;
  // Errors stay hidden until the first submit, then follow every edit
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const errors = hasSubmitted ? validateConnectionForm(values, opened) : NO_ERRORS;

  function submit(event: FormEvent): void {
    event.preventDefault();
    setHasSubmitted(true);
    if (!hasFormErrors(validateConnectionForm(values, opened))) onSubmit();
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
          {notice}
          <Container header={<Header variant="h2">Connection details</Header>}>
            <ConnectionNameFields
              values={values}
              errors={errors}
              isNameFixed={isEdit}
              onChange={onChange}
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
                onChange={onChange}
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
              onUsesCustomKeyChange={(usesCustomKey) => onChange({ usesCustomKey })}
              onChange={(kmsKeyIdentifier) => onChange({ kmsKeyIdentifier })}
            />
          </Container>
        </SpaceBetween>
      </Form>
    </form>
  );
}
