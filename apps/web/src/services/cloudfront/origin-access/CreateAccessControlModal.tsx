import { useState } from 'react';

import { dialogFailure } from '../../../components/dialog-failure';
import { FormModal } from '../../../components/FormModal';
import { useNotifications } from '../../../shell/notifications';
import { useCreateAccessControl } from '../cloudfront-queries';
import {
  fromAccessControlValues,
  toAccessControlValues,
  validateAccessControl,
} from './access-control-form';
import { AccessControlFields } from './AccessControlFields';

interface CreateAccessControlModalProps {
  /** From the form of an origin: the type and a name for it. */
  origin?: { type: string; suggestedName: string };
  onDismiss: () => void;
  onCreated?: (id: string) => void;
}

/** Mount it only while it is open. */
export function CreateAccessControlModal({
  origin,
  onDismiss,
  onCreated,
}: CreateAccessControlModalProps) {
  const { notify } = useNotifications();
  const create = useCreateAccessControl();
  const [values, setValues] = useState(() => ({
    ...toAccessControlValues(undefined, origin?.type),
    name: origin?.suggestedName ?? '',
  }));
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const errors = validateAccessControl(values, undefined);

  function save(): void {
    setHasSubmitted(true);
    if (Object.keys(errors).length > 0) return;
    const settings = fromAccessControlValues(values);
    create.mutate(settings, {
      onSuccess: ({ id }) => {
        notify({
          type: 'success',
          content: `Origin access control ${settings.name} was created.`,
        });
        onDismiss();
        onCreated?.(id);
      },
    });
  }

  return (
    <FormModal
      header="Create new OAC"
      saveLabel="Create"
      saving={create.isPending}
      error={dialogFailure(create.error, 'Failed to create origin access control')}
      onSave={save}
      onDismiss={onDismiss}
    >
      <AccessControlFields
        values={values}
        errors={hasSubmitted ? errors : {}}
        isOriginTypeFixed={origin !== undefined}
        onChange={(changes) => setValues((current) => ({ ...current, ...changes }))}
      />
    </FormModal>
  );
}
