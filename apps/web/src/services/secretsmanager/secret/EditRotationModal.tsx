import Alert from '@cloudscape-design/components/alert';
import { useState } from 'react';

import { freshData } from '../../../api/fresh-data';
import { useEditForm } from '../../../api/use-edit-form';
import { ChangedFieldsAlert } from '../../../components/ChangedFieldsAlert';
import { LoadingState } from '../../../components/LoadingState';
import { useNotifications } from '../../../shell/notifications';
import { RotationFields } from '../components/RotationFields';
import {
  describeRotation,
  draftFromRotation,
  hasRotationErrors,
  reapplyRotation,
  strategyNote,
  toRotationChanges,
  validateRotationEdit,
} from '../rotation-form';
import { secretsManagerApi } from '../secretsmanager-api';
import {
  secretsManagerKeys,
  useRotationSettings,
  useSecretsManagerMutation,
} from '../secretsmanager-queries';
import type { RotationInput, RotationSettings } from '../secretsmanager-types';
import { SecretModal } from './SecretModal';

const TITLE = 'Edit rotation configuration';
const NO_STRATEGY_NOTE =
  'The secret no longer has the value of a database, so saving does not change its rotation strategy.';

interface EditRotationModalProps {
  secretName: string;
  secretArn: string;
  onDismiss: () => void;
}

export function EditRotationModal(props: EditRotationModalProps) {
  const settings = useRotationSettings(props.secretName);
  const openedWith = freshData(settings);
  if (openedWith) return <EditRotationForm {...props} openedWith={openedWith} />;
  return (
    <SecretModal
      size="max"
      hasButtonsAtStart
      header={TITLE}
      primaryLabel="Save"
      loading={false}
      primaryDisabled
      error={settings.error}
      onPrimary={props.onDismiss}
      onDismiss={props.onDismiss}
    >
      {!settings.error && <LoadingState text="Loading rotation settings" />}
    </SecretModal>
  );
}

interface EditRotationFormProps extends EditRotationModalProps {
  openedWith: RotationSettings;
}

/** The step 3 fields. On: RotateSecret with the changed settings. Off: CancelRotateSecret. */
function EditRotationForm({ secretName, secretArn, onDismiss, openedWith }: EditRotationFormProps) {
  const { notify } = useNotifications();
  const form = useEditForm(
    secretsManagerKeys.rotationSettings(secretName),
    openedWith,
    draftFromRotation,
    { reapply: reapplyRotation, describe: describeRotation },
  );
  const { opened, values: draft, state: rotation } = form;
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const errors = hasSubmitted ? validateRotationEdit(opened, draft) : {};
  const saveRotation = useSecretsManagerMutation(
    (changes: RotationInput | null) =>
      changes
        ? secretsManagerApi.configureRotation(secretName, changes)
        : secretsManagerApi.cancelRotation(secretName),
    () => [secretName],
  );
  const changes = draft.enabled ? toRotationChanges(rotation, opened, draft) : null;

  function save(): void {
    setHasSubmitted(true);
    if (hasRotationErrors(validateRotationEdit(opened, draft))) return;
    // Rotation that stays as it is needs no request
    if (changes === null && draft.enabled === opened.enabled) {
      onDismiss();
      return;
    }
    saveRotation.mutate(changes, {
      onSuccess: () => {
        notify({
          type: 'success',
          content: draft.enabled
            ? `Rotation configuration of secret ${secretName} updated.`
            : `Automatic rotation of secret ${secretName} turned off.`,
        });
        onDismiss();
      },
      onError: (error) => void form.reloadAfter(error),
    });
  }

  return (
    <SecretModal
      size="max"
      hasButtonsAtStart
      header={TITLE}
      primaryLabel="Save"
      loading={saveRotation.isPending}
      error={saveRotation.error}
      onPrimary={save}
      onDismiss={onDismiss}
    >
      <RotationFields
        draft={draft}
        onChange={form.change}
        errors={errors}
        strategy={rotation.strategy ? { secretArn, note: strategyNote(opened, draft) } : undefined}
      />
      {rotation.strategyError && (
        <Alert type="info" header="The rotation strategy is not shown">
          It is a part of the secret value, which could not be read: {rotation.strategyError}
        </Alert>
      )}
      {form.hasChanged && (
        <ChangedFieldsAlert
          setting="The rotation"
          replaced={form.replaced}
          notes={openedWith.strategy && !rotation.strategy ? [NO_STRATEGY_NOTE] : []}
        />
      )}
    </SecretModal>
  );
}
