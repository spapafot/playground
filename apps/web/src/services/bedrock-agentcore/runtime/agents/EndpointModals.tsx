import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import Modal from '@cloudscape-design/components/modal';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Textarea from '@cloudscape-design/components/textarea';
import { type FormEvent, type ReactNode, useState } from 'react';

import { dialogFailure } from '../../../../components/dialog-failure';
import { FormModal } from '../../../../components/FormModal';
import {
  type FailureMessage,
  useNotifications,
  useReportError,
} from '../../../../shell/notifications';
import { changedFields } from '../../../../utils/changed-fields';
import { updateFailure } from '../../components/update-failure';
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

interface EndpointFormModalProps {
  header: string;
  submitLabel: string;
  isSubmitting: boolean;
  /** Why the last save failed, shown in the dialog so the input can be corrected. */
  error: FailureMessage | undefined;
  onSubmit: () => void;
  onDismiss: () => void;
  children: ReactNode;
}

/** A dialog whose fields submit with Enter or the primary button. */
function EndpointFormModal({
  header,
  submitLabel,
  isSubmitting,
  error,
  onSubmit,
  onDismiss,
  children,
}: EndpointFormModalProps) {
  function submit(event: FormEvent): void {
    event.preventDefault();
    onSubmit();
  }
  return (
    <FormModal
      header={header}
      saveLabel={submitLabel}
      saving={isSubmitting}
      error={error}
      onSave={onSubmit}
      onDismiss={onDismiss}
    >
      <form onSubmit={submit} noValidate>
        <SpaceBetween size="l">{children}</SpaceBetween>
        {/* Lets Enter in a text field submit the dialog */}
        <button type="submit" hidden aria-hidden tabIndex={-1} />
      </form>
    </FormModal>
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
    <EndpointFormModal
      header="Add endpoint"
      submitLabel="Add endpoint"
      isSubmitting={createEndpoint.isPending}
      error={dialogFailure(createEndpoint.error, 'Failed to add the endpoint')}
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
        <VersionSelect
          agentRuntimeId={agentRuntimeId}
          value={version}
          latestVersion={latestVersion}
          onChange={setVersion}
        />
      </FormField>
    </EndpointFormModal>
  );
}

/** The service has no way to clear a description: it refuses an empty one. */
function editedDescriptionError(stored: string, description: string): string | null {
  if (stored && !description) return 'A description can be changed but not removed.';
  return descriptionError(description);
}

interface EditEndpointModalProps {
  agentRuntimeId: string;
  /** As it was when the dialog opened; what the user changed is measured against it. */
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
  const opened = {
    version: endpoint.targetVersion ?? latestVersion,
    description: endpoint.description ?? '',
  };
  const [version, setVersion] = useState(opened.version);
  const [description, setDescription] = useState(opened.description);
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const error = editedDescriptionError(opened.description, description);

  function submit(): void {
    setHasSubmitted(true);
    if (error || updateEndpoint.isPending) return;
    const input = changedFields(opened, { version, description });
    if (Object.keys(input).length === 0) {
      onDismiss();
      return;
    }
    updateEndpoint.mutate(
      { name: endpoint.name, input },
      {
        onSuccess: () => {
          notify({ type: 'success', content: `Endpoint ${endpoint.name} updated.` });
          onDismiss();
        },
      },
    );
  }

  return (
    <EndpointFormModal
      header={`Edit endpoint ${endpoint.name}`}
      submitLabel="Save changes"
      isSubmitting={updateEndpoint.isPending}
      error={
        updateEndpoint.error
          ? updateFailure(updateEndpoint.error, `endpoint ${endpoint.name}`)
          : undefined
      }
      onSubmit={submit}
      onDismiss={onDismiss}
    >
      <FormField label="Version" description="The version of the agent the endpoint serves.">
        <VersionSelect
          agentRuntimeId={agentRuntimeId}
          value={version}
          latestVersion={latestVersion}
          onChange={setVersion}
        />
      </FormField>
      <DescriptionField
        value={description}
        onChange={setDescription}
        errorText={hasSubmitted ? error : null}
      />
    </EndpointFormModal>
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
