import Alert from '@cloudscape-design/components/alert';
import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import Modal from '@cloudscape-design/components/modal';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Textarea from '@cloudscape-design/components/textarea';
import { type FormEvent, type ReactNode, useState } from 'react';

import { useNotifications, useReportError } from '../../../../shell/notifications';
import { VersionSelect } from '../components/VersionSelect';
import {
  useCreateAgentRuntimeEndpoint,
  useDeleteAgentRuntimeEndpoint,
  useUpdateAgentRuntimeEndpoint,
} from '../runtime-queries';
import type { AgentRuntimeEndpoint } from '../runtime-types';
import { MAX_ENDPOINT_DESCRIPTION_LENGTH, NAME_CONSTRAINT, nameError } from './agent-form';

function descriptionError(description: string): string | null {
  return description.length > MAX_ENDPOINT_DESCRIPTION_LENGTH
    ? 'The description can have up to 256 characters.'
    : null;
}

interface FormModalProps {
  header: string;
  submitLabel: string;
  isSubmitting: boolean;
  /** The last failure, shown in the dialog so the input can be corrected. */
  errorMessage: string | null;
  onSubmit: () => void;
  onDismiss: () => void;
  children: ReactNode;
}

/** A dialog whose fields submit with Enter or the primary button. */
function FormModal({
  header,
  submitLabel,
  isSubmitting,
  errorMessage,
  onSubmit,
  onDismiss,
  children,
}: FormModalProps) {
  function submit(event: FormEvent): void {
    event.preventDefault();
    onSubmit();
  }
  return (
    <Modal
      visible
      header={header}
      closeAriaLabel="Close dialog"
      onDismiss={onDismiss}
      footer={
        <Box float="right">
          <SpaceBetween direction="horizontal" size="xs">
            <Button variant="link" onClick={onDismiss}>
              Cancel
            </Button>
            <Button variant="primary" loading={isSubmitting} onClick={onSubmit}>
              {submitLabel}
            </Button>
          </SpaceBetween>
        </Box>
      }
    >
      <form onSubmit={submit} noValidate>
        <SpaceBetween size="l">
          {errorMessage && <Alert type="error">{errorMessage}</Alert>}
          {children}
          {/* Lets Enter in a text field submit the dialog */}
          <button type="submit" hidden aria-hidden tabIndex={-1} />
        </SpaceBetween>
      </form>
    </Modal>
  );
}

function DescriptionField({
  value,
  onChange,
  errorText,
}: {
  value: string;
  onChange: (value: string) => void;
  errorText: string | null | undefined;
}) {
  return (
    <FormField
      label={
        <>
          Description - <i>optional</i>
        </>
      }
      constraintText="Up to 256 characters."
      errorText={errorText}
    >
      <Textarea
        value={value}
        placeholder="Enter description"
        invalid={Boolean(errorText)}
        onChange={({ detail }) => onChange(detail.value)}
      />
    </FormField>
  );
}

interface AddEndpointModalProps {
  agentRuntimeId: string;
  latestVersion: string;
  onDismiss: () => void;
}

export function AddEndpointModal({
  agentRuntimeId,
  latestVersion,
  onDismiss,
}: AddEndpointModalProps) {
  const { notify } = useNotifications();
  const createEndpoint = useCreateAgentRuntimeEndpoint(agentRuntimeId);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [version, setVersion] = useState(latestVersion);
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const errors = {
    name: nameError(name, 'Enter an endpoint name.'),
    description: descriptionError(description),
  };

  function submit(): void {
    setHasSubmitted(true);
    if (errors.name || errors.description || createEndpoint.isPending) return;
    createEndpoint.mutate(
      { name, version, description: description || undefined },
      {
        onSuccess: (endpoint) => {
          notify({ type: 'success', content: `Endpoint ${endpoint.name} added.` });
          onDismiss();
        },
      },
    );
  }

  return (
    <FormModal
      header="Add endpoint"
      submitLabel="Add endpoint"
      isSubmitting={createEndpoint.isPending}
      errorMessage={createEndpoint.error?.message ?? null}
      onSubmit={submit}
      onDismiss={onDismiss}
    >
      <FormField
        label="Endpoint name"
        constraintText={NAME_CONSTRAINT}
        errorText={hasSubmitted ? errors.name : null}
      >
        <Input
          value={name}
          placeholder="Enter endpoint name"
          invalid={hasSubmitted && Boolean(errors.name)}
          onChange={({ detail }) => setName(detail.value)}
        />
      </FormField>
      <DescriptionField
        value={description}
        onChange={setDescription}
        errorText={hasSubmitted ? errors.description : null}
      />
      <FormField label="Version" description="The version of the agent the endpoint serves.">
        <VersionSelect value={version} latestVersion={latestVersion} onChange={setVersion} />
      </FormField>
    </FormModal>
  );
}

interface EditEndpointModalProps {
  agentRuntimeId: string;
  endpoint: AgentRuntimeEndpoint;
  latestVersion: string;
  onDismiss: () => void;
}

export function EditEndpointModal({
  agentRuntimeId,
  endpoint,
  latestVersion,
  onDismiss,
}: EditEndpointModalProps) {
  const { notify } = useNotifications();
  const updateEndpoint = useUpdateAgentRuntimeEndpoint(agentRuntimeId);
  const [version, setVersion] = useState(endpoint.targetVersion ?? latestVersion);
  const [description, setDescription] = useState(endpoint.description ?? '');
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const error = descriptionError(description);

  function submit(): void {
    setHasSubmitted(true);
    if (error || updateEndpoint.isPending) return;
    updateEndpoint.mutate(
      { name: endpoint.name, input: { version, description: description || undefined } },
      {
        onSuccess: () => {
          notify({ type: 'success', content: `Endpoint ${endpoint.name} updated.` });
          onDismiss();
        },
      },
    );
  }

  return (
    <FormModal
      header={`Edit endpoint ${endpoint.name}`}
      submitLabel="Save changes"
      isSubmitting={updateEndpoint.isPending}
      errorMessage={updateEndpoint.error?.message ?? null}
      onSubmit={submit}
      onDismiss={onDismiss}
    >
      <FormField label="Version" description="The version of the agent the endpoint serves.">
        <VersionSelect value={version} latestVersion={latestVersion} onChange={setVersion} />
      </FormField>
      <DescriptionField
        value={description}
        onChange={setDescription}
        errorText={hasSubmitted ? error : null}
      />
    </FormModal>
  );
}

interface DeleteEndpointModalProps {
  agentRuntimeId: string;
  endpointName: string;
  onDismiss: () => void;
  onDeleted: () => void;
}

export function DeleteEndpointModal({
  agentRuntimeId,
  endpointName,
  onDismiss,
  onDeleted,
}: DeleteEndpointModalProps) {
  const { notify } = useNotifications();
  const reportError = useReportError();
  const deleteEndpoint = useDeleteAgentRuntimeEndpoint(agentRuntimeId);

  function confirmDelete(): void {
    deleteEndpoint.mutate(endpointName, {
      onSuccess: () => {
        notify({ type: 'success', content: `Endpoint ${endpointName} deleted.` });
        onDeleted();
      },
      onError: (error) => {
        reportError(error, `Failed to delete endpoint ${endpointName}`);
        onDismiss();
      },
    });
  }

  return (
    <Modal
      visible
      header={`Delete endpoint ${endpointName}?`}
      closeAriaLabel="Close dialog"
      onDismiss={onDismiss}
      footer={
        <Box float="right">
          <SpaceBetween direction="horizontal" size="xs">
            <Button variant="link" onClick={onDismiss}>
              Cancel
            </Button>
            <Button variant="primary" loading={deleteEndpoint.isPending} onClick={confirmDelete}>
              Delete
            </Button>
          </SpaceBetween>
        </Box>
      }
    >
      Delete the endpoint <b>{endpointName}</b>? Clients that call it can no longer reach the agent.
    </Modal>
  );
}
