import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import { useEditForm } from '../../../api/use-edit-form';
import { saveFailure } from '../../../api/use-loaded-state';
import { ChangedFieldsAlert } from '../../../components/ChangedFieldsAlert';
import { FormModal } from '../../../components/FormModal';
import { useNotifications } from '../../../shell/notifications';
import { isSameValue } from '../../../utils/changed-fields';
import { errorsOfChanges } from '../../../utils/edited-form';
import { cloudFrontKeys } from '../cloudfront-queries';
import type { FunctionDetail, FunctionSettings } from '../cloudfront-types';
import { descriptionError, type FunctionErrors } from './function-form';
import { useUpdateFunction } from './function-queries';
import { DescriptionField, RuntimeField } from './FunctionSettingsFields';

function settingsOf({ description, development }: FunctionDetail): FunctionSettings {
  return { description, runtime: development.runtime };
}

interface EditFunctionModalProps {
  /** As it is when the dialog opens. */
  edgeFunction: FunctionDetail;
  onDismiss: () => void;
}

/** Built without a capture. Mount it only while it is open. */
export function EditFunctionModal({ edgeFunction, onDismiss }: EditFunctionModalProps) {
  const { name } = edgeFunction;
  const { notify } = useNotifications();
  const update = useUpdateFunction(name);
  const form = useEditForm(cloudFrontKeys.function(name), edgeFunction, settingsOf, {
    describe: ({ description, runtime }) => ({
      Description: description,
      'Development runtime': runtime,
    }),
  });
  const { values, opened } = form;
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const tooLong = descriptionError(values);
  const errors: FunctionErrors = errorsOfChanges(
    { ...(tooLong && { description: tooLong }) },
    values,
    opened,
  );

  function save(): void {
    setHasSubmitted(true);
    if (errors.description) return;
    if (isSameValue(values, opened)) {
      onDismiss();
      return;
    }
    update.mutate(
      { ...values, loaded: opened },
      {
        onSuccess: () => {
          notify({ type: 'success', content: `Function ${name} was updated.` });
          onDismiss();
        },
        onError: (error) => form.reloadAfter(error),
      },
    );
  }

  return (
    <FormModal
      size="large"
      header="Edit function details"
      saving={update.isPending}
      error={saveFailure(update.error, 'Failed to update function')}
      onSave={save}
      onDismiss={onDismiss}
    >
      <SpaceBetween size="l">
        <DescriptionField
          value={values.description}
          error={hasSubmitted ? errors.description : undefined}
          onChange={(description) => form.change({ description })}
        />
        <RuntimeField
          value={values.runtime}
          hasKeyValueStore={form.state.development.keyValueStores.length > 0}
          onChange={(runtime) => form.change({ runtime })}
        />
        {form.hasChanged && <ChangedFieldsAlert setting="The function" replaced={form.replaced} />}
      </SpaceBetween>
    </FormModal>
  );
}
