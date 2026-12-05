import AttributeEditor from '@cloudscape-design/components/attribute-editor';
import Container from '@cloudscape-design/components/container';
import Form from '@cloudscape-design/components/form';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState, type FormEvent } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { type ApiError, isNotFound } from '../../../../api/client';
import { FormActions } from '../../../../components/FormActions';
import { LoadingState } from '../../../../components/LoadingState';
import { NotFoundState } from '../../../../components/NotFoundState';
import { ResourceErrorAlert } from '../../../../components/ResourceErrorAlert';
import { useNotifications, useReportError } from '../../../../shell/notifications';
import { applicationsPaths } from '../applications-paths';
import {
  useCreateResourceServer,
  useResourceServer,
  useUpdateResourceServer,
} from '../applications-queries';
import type { ResourceServer, ResourceServerScope } from '../applications-types';
import {
  hasResourceServerErrors,
  IDENTIFIER_CONSTRAINT,
  MAX_SCOPES,
  NAME_CONSTRAINT,
  type ResourceServerErrors,
  type ResourceServerFormState,
  toResourceServer,
  validateResourceServer,
} from './resource-server-form';

const NO_ERRORS: ResourceServerErrors = { scopes: [] };
/** Cognito answers a taken identifier with InvalidParameterException "... already exists ...". */
const TAKEN_IDENTIFIER_TEXT = 'already exists';

interface ResourceServerFormProps {
  title: string;
  submitLabel: string;
  initialState: ResourceServerFormState;
  isEdit: boolean;
  isSubmitting: boolean;
  /** An error the API gave for the identifier, shown under the field. */
  identifierError?: string;
  onSubmit: (server: ResourceServer) => void;
  onCancel: () => void;
}

function ScopesEditor({
  scopes,
  errors,
  onChange,
}: {
  scopes: ResourceServerScope[];
  errors: ResourceServerErrors['scopes'];
  onChange: (scopes: ResourceServerScope[]) => void;
}) {
  function changeScope(index: number, changes: Partial<ResourceServerScope>): void {
    onChange(
      scopes.map((scope, current) => (current === index ? { ...scope, ...changes } : scope)),
    );
  }

  return (
    <AttributeEditor<ResourceServerScope>
      items={scopes}
      definition={[
        {
          label: 'Scope name',
          control: (scope, index) => (
            <Input
              value={scope.scopeName}
              placeholder="read"
              ariaLabel={`Scope name ${index + 1}`}
              onChange={({ detail }) => changeScope(index, { scopeName: detail.value })}
            />
          ),
          errorText: (_scope, index) => errors[index]?.scopeName,
        },
        {
          label: 'Description',
          control: (scope, index) => (
            <Input
              value={scope.scopeDescription}
              placeholder="Read access"
              ariaLabel={`Description ${index + 1}`}
              onChange={({ detail }) => changeScope(index, { scopeDescription: detail.value })}
            />
          ),
          errorText: (_scope, index) => errors[index]?.scopeDescription,
        },
      ]}
      addButtonText="Add custom scope"
      removeButtonText="Remove"
      disableAddButton={scopes.length >= MAX_SCOPES}
      additionalInfo={`You can add up to ${MAX_SCOPES} custom scopes.`}
      empty="No custom scopes"
      onAddButtonClick={() => onChange([...scopes, { scopeName: '', scopeDescription: '' }])}
      onRemoveButtonClick={({ detail }) =>
        onChange(scopes.filter((_scope, index) => index !== detail.itemIndex))
      }
    />
  );
}

function ResourceServerForm({
  title,
  submitLabel,
  initialState,
  isEdit,
  isSubmitting,
  identifierError,
  onSubmit,
  onCancel,
}: ResourceServerFormProps) {
  const [state, setState] = useState(initialState);
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const errors = hasSubmitted ? validateResourceServer(state) : NO_ERRORS;

  function update(changes: Partial<ResourceServerFormState>): void {
    setState((current) => ({ ...current, ...changes }));
  }

  function submit(event: FormEvent): void {
    event.preventDefault();
    setHasSubmitted(true);
    if (hasResourceServerErrors(validateResourceServer(state))) return;
    onSubmit(toResourceServer(state));
  }

  return (
    <form onSubmit={submit}>
      <Form
        header={<Header variant="h1">{title}</Header>}
        actions={
          <FormActions submitLabel={submitLabel} isSubmitting={isSubmitting} onCancel={onCancel} />
        }
      >
        <SpaceBetween size="l">
          <Container header={<Header variant="h2">Resource server</Header>}>
            <SpaceBetween size="l">
              <FormField
                label="Resource server name"
                description="A friendly name for the resource server, for example Weather API."
                constraintText={NAME_CONSTRAINT}
                errorText={errors.name}
              >
                <Input
                  value={state.name}
                  onChange={({ detail }) => update({ name: detail.value })}
                />
              </FormField>
              <FormField
                label="Resource server identifier"
                description="A unique identifier for the resource server. App clients request its scopes as <identifier>/<scope name>."
                constraintText={isEdit ? "The identifier can't be changed." : IDENTIFIER_CONSTRAINT}
                errorText={errors.identifier ?? identifierError}
              >
                <Input
                  value={state.identifier}
                  readOnly={isEdit}
                  placeholder="https://api.example.com"
                  onChange={({ detail }) => update({ identifier: detail.value })}
                />
              </FormField>
            </SpaceBetween>
          </Container>
          <Container
            header={
              <Header
                variant="h2"
                description="Scopes that app clients can request in access tokens for this resource server."
              >
                Custom scopes
              </Header>
            }
          >
            <ScopesEditor
              scopes={state.scopes}
              errors={errors.scopes}
              onChange={(scopes) => update({ scopes })}
            />
          </Container>
        </SpaceBetween>
      </Form>
    </form>
  );
}

/** Built without a capture. */
export function CreateResourceServerPage() {
  const { poolId = '' } = useParams();
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const createServer = useCreateResourceServer(poolId);
  const [rejection, setRejection] = useState<string | undefined>();
  const listPath = applicationsPaths.resourceServers(poolId);

  function create(server: ResourceServer): void {
    setRejection(undefined);
    createServer.mutate(server, {
      onSuccess: () => {
        notify({ type: 'success', content: `Resource server ${server.name} created.` });
        navigate(listPath);
      },
      onError: (error: ApiError) => {
        if (error.message.includes(TAKEN_IDENTIFIER_TEXT)) {
          setRejection(error.message);
          return;
        }
        reportError(error, 'Failed to create resource server');
      },
    });
  }

  return (
    <ResourceServerForm
      title="Create resource server"
      submitLabel="Create resource server"
      initialState={{ name: '', identifier: '', scopes: [] }}
      isEdit={false}
      isSubmitting={createServer.isPending}
      identifierError={rejection}
      onSubmit={create}
      onCancel={() => navigate(listPath)}
    />
  );
}

function EditResourceServerForm({ poolId, server }: { poolId: string; server: ResourceServer }) {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const updateServer = useUpdateResourceServer(poolId, server.identifier);
  const listPath = applicationsPaths.resourceServers(poolId);

  function save(changed: ResourceServer): void {
    updateServer.mutate(
      { name: changed.name, scopes: changed.scopes },
      {
        onSuccess: () => {
          notify({ type: 'success', content: `Resource server ${changed.name} updated.` });
          navigate(listPath);
        },
        onError: (error) => reportError(error, 'Failed to update resource server'),
      },
    );
  }

  return (
    <ResourceServerForm
      title="Edit resource server"
      submitLabel="Save changes"
      initialState={server}
      isEdit
      isSubmitting={updateServer.isPending}
      onSubmit={save}
      onCancel={() => navigate(listPath)}
    />
  );
}

/** Built without a capture. The identifier is read-only: Cognito cannot change it. */
export function EditResourceServerPage() {
  const { poolId = '', identifier = '' } = useParams();
  const { data: server, error, refetch } = useResourceServer(poolId, identifier);

  if (isNotFound(error)) {
    return (
      <NotFoundState
        title="Resource server not found"
        message={`The resource server ${identifier} does not exist in this user pool.`}
        backHref={applicationsPaths.resourceServers(poolId)}
        backText="Go to Resource servers"
      />
    );
  }
  if (error) {
    return (
      <ResourceErrorAlert
        error={error}
        resourceLabel="resource server"
        onRetry={() => void refetch()}
      />
    );
  }
  if (!server) return <LoadingState text="Loading resource server" />;
  return <EditResourceServerForm poolId={poolId} server={server} />;
}
