import FormField from '@cloudscape-design/components/form-field';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Textarea from '@cloudscape-design/components/textarea';
import type { QueryKey, UseMutationResult } from '@tanstack/react-query';
import { useState } from 'react';

import { type ApiError, isChangedSinceOpened } from '../../../api/client';
import { FormModal } from '../../../components/FormModal';
import { useNotifications } from '../../../shell/notifications';
import { ChangedAlert } from './ChangedAlert';
import { another, rebaseForm } from './rebase-form';
import { updateFailure } from './update-failure';
import { useRebasedForm } from './use-rebased-form';

interface Described {
  name: string;
  description: string | null;
}

interface EditDescriptionModalProps<Resource extends Described> {
  /** In lower case, for example "policy engine". */
  resourceType: string;
  resource: Resource;
  /** Of the query that holds the resource. */
  queryKey: QueryKey;
  saving: Pick<
    UseMutationResult<
      Resource,
      ApiError,
      { description: string; loaded: { description: string | null } }
    >,
    'mutate' | 'isPending' | 'error'
  >;
  maxLength: number;
  constraintText: string;
  onDismiss: () => void;
}

const toValues = ({ description }: Described) => ({ description: description ?? '' });

/**
 * For a resource whose description is all that the service changes. The service refuses an empty
 * one, so a description cannot be removed. Mount it only while it is open.
 */
export function EditDescriptionModal<Resource extends Described>({
  resourceType,
  resource,
  queryKey,
  saving,
  maxLength,
  constraintText,
  onDismiss,
}: EditDescriptionModalProps<Resource>) {
  const { notify } = useNotifications();
  const { opened, values, change, replaced, reloadAfter } = useRebasedForm({
    queryKey,
    openedWith: resource,
    toValues,
    rebase: (before: Resource, edited, stored: Resource) =>
      rebaseForm(toValues(before), edited, toValues(stored), {
        description: another('description'),
      }),
  });
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const { description } = values;
  const label = `${resourceType.charAt(0).toUpperCase()}${resourceType.slice(1)}`;
  const { error } = saving;

  function descriptionError(): string | null {
    if (opened.description && !description) return 'A description can be changed but not removed.';
    return description.length > maxLength ? constraintText : null;
  }

  function save(): void {
    setHasSubmitted(true);
    if (descriptionError()) return;
    if (description === (opened.description ?? '')) {
      onDismiss();
      return;
    }
    saving.mutate(
      { description, loaded: { description: opened.description } },
      {
        onSuccess: () => {
          notify({ type: 'success', content: `${label} ${resource.name} updated.` });
          onDismiss();
        },
        onError: (failure) => reloadAfter(failure),
      },
    );
  }

  return (
    <FormModal
      header={`Edit ${resourceType}`}
      saving={saving.isPending}
      error={
        error && !isChangedSinceOpened(error)
          ? updateFailure(error, `${resourceType} ${resource.name}`)
          : undefined
      }
      onSave={save}
      onDismiss={onDismiss}
    >
      <SpaceBetween size="l">
        <FormField
          label={
            <>
              Description - <i>optional</i>
            </>
          }
          constraintText={constraintText}
          errorText={hasSubmitted ? descriptionError() : null}
        >
          <Textarea
            value={description}
            placeholder="Enter a description"
            onChange={({ detail }) => change({ description: detail.value })}
          />
        </FormField>
        <ChangedAlert setting={`The ${resourceType}`} replaced={replaced} />
      </SpaceBetween>
    </FormModal>
  );
}
