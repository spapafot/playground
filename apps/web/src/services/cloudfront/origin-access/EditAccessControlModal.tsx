import { useState } from 'react';

import { useEditForm } from '../../../api/use-edit-form';
import { freshData } from '../../../api/fresh-data';
import { saveFailure } from '../../../api/use-loaded-state';
import { ChangedFieldsAlert } from '../../../components/ChangedFieldsAlert';
import { DialogError } from '../../../components/DialogError';
import { dialogFailure } from '../../../components/dialog-failure';
import { FormModal } from '../../../components/FormModal';
import { LoadingState } from '../../../components/LoadingState';
import { OpenedForm } from '../../../components/OpenedForm';
import { useNotifications } from '../../../shell/notifications';
import { isSameValue } from '../../../utils/changed-fields';
import { keepStored } from '../../../utils/edited-form';
import { cloudFrontKeys, useAccessControl, useUpdateAccessControl } from '../cloudfront-queries';
import type { OriginAccessControlDetail, OriginAccessControlSettings } from '../cloudfront-types';
import {
  type AccessControlValues,
  fromAccessControlValues,
  ORIGIN_TYPE_LABELS,
  reapplyAccessControl,
  SIGNING_PROTOCOL_LABELS,
  signingBehaviorLabel,
  toAccessControlValues,
  validateAccessControl,
} from './access-control-form';
import { AccessControlFields } from './AccessControlFields';

const HEADER = 'Edit origin access control';

function settingsOf(control: OriginAccessControlDetail): OriginAccessControlSettings {
  const { name, description, originType, signingBehavior, signingProtocol } = control;
  return { name, description, originType, signingBehavior, signingProtocol };
}

function describe(values: AccessControlValues) {
  const settings = fromAccessControlValues(values);
  return {
    Name: settings.name,
    Description: settings.description,
    'Signing behavior': signingBehaviorLabel(settings.signingBehavior),
    'Origin type': ORIGIN_TYPE_LABELS[settings.originType] ?? settings.originType,
    'Signing protocol':
      SIGNING_PROTOCOL_LABELS[settings.signingProtocol] ?? settings.signingProtocol,
  };
}

interface FormProps {
  control: OriginAccessControlDetail;
  onDismiss: () => void;
}

function EditForm({ control, onDismiss }: FormProps) {
  const { notify } = useNotifications();
  const update = useUpdateAccessControl(control.id);
  const form = useEditForm(
    cloudFrontKeys.accessControl(control.id),
    control,
    (state: OriginAccessControlDetail) => toAccessControlValues(state),
    { reapply: reapplyAccessControl, describe },
  );
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const errors = validateAccessControl(form.values, form.opened);

  function save(): void {
    setHasSubmitted(true);
    if (Object.keys(errors).length > 0) return;
    const stored = settingsOf(form.state);
    const edited = keepStored(
      stored,
      fromAccessControlValues(form.opened, stored),
      fromAccessControlValues(form.values, stored),
    );
    if (isSameValue(edited, stored)) {
      onDismiss();
      return;
    }
    update.mutate(
      { ...edited, loaded: stored },
      {
        onSuccess: () => {
          notify({ type: 'success', content: `Origin access control ${edited.name} was updated.` });
          onDismiss();
        },
        onError: (error) => form.reloadAfter(error),
      },
    );
  }

  return (
    <FormModal
      header={HEADER}
      saving={update.isPending}
      error={saveFailure(update.error, 'Failed to update origin access control')}
      onSave={save}
      onDismiss={onDismiss}
    >
      {form.hasChanged && (
        <ChangedFieldsAlert setting="The origin access control" replaced={form.replaced} />
      )}
      <AccessControlFields
        values={form.values}
        errors={hasSubmitted ? errors : {}}
        // The type of an origin that uses the control wouldn't change with it
        isOriginTypeFixed={control.usedBy.length > 0}
        onChange={form.change}
      />
    </FormModal>
  );
}

/** Reads the control before it opens the form. Mount it only while it is open. */
export function EditAccessControlModal({ id, onDismiss }: { id: string; onDismiss: () => void }) {
  const query = useAccessControl(id);
  const control = freshData(query);
  if (control) {
    return (
      <OpenedForm openedWith={control}>
        {(opened) => <EditForm control={opened} onDismiss={onDismiss} />}
      </OpenedForm>
    );
  }
  const failure = dialogFailure(query.error, 'Failed to load origin access control');
  return (
    <FormModal
      header={HEADER}
      saving={false}
      saveDisabled
      onSave={() => undefined}
      onDismiss={onDismiss}
    >
      {failure ? (
        <DialogError error={failure} />
      ) : (
        <LoadingState text="Loading origin access control" />
      )}
    </FormModal>
  );
}
