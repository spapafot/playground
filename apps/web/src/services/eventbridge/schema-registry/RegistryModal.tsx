import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import Modal from '@cloudscape-design/components/modal';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Textarea from '@cloudscape-design/components/textarea';
import { type FormEvent, useState } from 'react';

import type { ApiError } from '../../../api/client';
import { TagsEditor } from '../../../components/TagsEditor';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { fromTagMap, toTagMap } from '../../../utils/tags';
import { toKeyErrors } from '../eventbridge-tags';
import { OptionalLabel } from '../components/OptionalLabel';
import {
  buildCreateRegistryInput,
  hasFormErrors,
  REGISTRY_NAME_CONSTRAINT,
  type RegistryFormValues,
  validateRegistryForm,
} from './schema-form-model';
import type { RegistryDetail } from './schema-types';
import { useCreateRegistry, useSetRegistryTags, useUpdateRegistry } from './schemas-queries';

const DESCRIPTION_ROWS = 3;
const FORM_ID = 'schema-registry-form';

interface RegistryModalProps {
  /** The registry to edit; without one the dialog creates a registry. */
  registry?: RegistryDetail;
  /** Called with the registry's name once it is saved. */
  onSaved: (name: string) => void;
  onDismiss: () => void;
}

/** Built without a capture. "Create registry" and "Edit registry". Mount it only while open. */
export function RegistryModal({ registry, onSaved, onDismiss }: RegistryModalProps) {
  const { notify } = useNotifications();
  const reportError = useReportError();
  const isCreate = registry === undefined;
  const registryName = registry?.name ?? '';
  const creation = useCreateRegistry();
  const update = useUpdateRegistry(registryName);
  const tagging = useSetRegistryTags(registryName);
  const [values, setValues] = useState<RegistryFormValues>(() => ({
    name: registryName,
    description: registry?.description ?? '',
    tags: fromTagMap(registry?.tags ?? {}),
  }));
  // Errors stay hidden until the first submit, then follow every edit
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const errors = hasSubmitted ? validateRegistryForm(values, isCreate) : {};
  const isSaving = creation.isPending || update.isPending || tagging.isPending;

  function change(changes: Partial<RegistryFormValues>): void {
    setValues((current) => ({ ...current, ...changes }));
  }

  function finish(name: string, verb: string): void {
    notify({ type: 'success', content: `Registry ${name} was ${verb} successfully.` });
    onSaved(name);
  }

  function saveEdit(): void {
    const onError = (error: ApiError) => reportError(error, 'Failed to save registry');
    update.mutate(values.description.trim() || undefined, {
      onSuccess: () =>
        tagging.mutate(toTagMap(values.tags), {
          onSuccess: () => finish(registryName, 'saved'),
          onError,
        }),
      onError,
    });
  }

  function submit(event: FormEvent): void {
    event.preventDefault();
    setHasSubmitted(true);
    if (hasFormErrors(validateRegistryForm(values, isCreate))) return;
    if (!isCreate) {
      saveEdit();
      return;
    }
    const input = buildCreateRegistryInput(values);
    creation.mutate(input, {
      onSuccess: () => finish(input.name, 'created'),
      onError: (error) => reportError(error, 'Failed to create registry'),
    });
  }

  return (
    <Modal
      visible
      size="large"
      header={isCreate ? 'Create registry' : `Edit registry ${registryName}`}
      closeAriaLabel="Close dialog"
      onDismiss={onDismiss}
      footer={
        <Box float="right">
          <SpaceBetween direction="horizontal" size="xs">
            <Button variant="link" onClick={onDismiss}>
              Cancel
            </Button>
            <Button variant="primary" form={FORM_ID} formAction="submit" loading={isSaving}>
              {isCreate ? 'Create' : 'Save changes'}
            </Button>
          </SpaceBetween>
        </Box>
      }
    >
      <form id={FORM_ID} onSubmit={submit} noValidate>
        <SpaceBetween size="l">
          {isCreate && (
            <FormField
              label="Registry name"
              constraintText={REGISTRY_NAME_CONSTRAINT}
              errorText={errors.name}
            >
              <Input
                value={values.name}
                placeholder="Enter registry name"
                onChange={({ detail }) => change({ name: detail.value })}
              />
            </FormField>
          )}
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
          <FormField label={<OptionalLabel>Tags</OptionalLabel>} stretch>
            <TagsEditor
              tags={values.tags}
              keyErrors={errors.tags ? toKeyErrors(errors.tags) : {}}
              empty="No tags associated with this registry."
              onChange={(tags) => change({ tags })}
            />
          </FormField>
        </SpaceBetween>
      </form>
    </Modal>
  );
}
