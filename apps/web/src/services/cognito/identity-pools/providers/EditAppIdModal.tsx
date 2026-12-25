import { useState } from 'react';

import { saveFailure, useLoadedState } from '../../../../api/use-loaded-state';
import { ChangedElsewhereAlert } from '../../../../components/ChangedElsewhereAlert';
import { FormModal } from '../../../../components/FormModal';
import { useNotifications } from '../../../../shell/notifications';
import { AppIdFields } from '../fields/ProviderIdFields';
import type { IdentityPoolDetail, SocialProviderKind } from '../identity-pool-types';
import { identityPoolKeys, useUpdateAppId } from '../identity-pools-queries';
import { type ProviderIdErrors, validateAppId } from '../provider-form';
import { SOCIAL_PROVIDERS } from '../provider-sources';

interface EditAppIdModalProps {
  /** As it was when the dialog opened. */
  pool: IdentityPoolDetail;
  kind: SocialProviderKind;
  onDismiss: () => void;
}

function appIdOf(pool: IdentityPoolDetail, kind: SocialProviderKind): string {
  const provider = pool.providers.find((candidate) => candidate.kind === kind);
  return provider && 'appId' in provider ? provider.appId : '';
}

/** The app ID of a social provider, and for Twitter the consumer secret. */
export function EditAppIdModal({ pool, kind, onDismiss }: EditAppIdModalProps) {
  const { notify } = useNotifications();
  const provider = pool.providers.find((candidate) => candidate.kind === kind);
  const loaded = useLoadedState(identityPoolKeys.pool(pool.id), pool);
  const loadedAppId = appIdOf(loaded.state, kind);
  const updateAppId = useUpdateAppId(pool.id, provider?.key ?? '');
  const [values, setValues] = useState({ appId: loadedAppId, consumerSecret: '' });
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const { idLabel } = SOCIAL_PROVIDERS[kind];
  const appId = values.appId.trim();
  const consumerSecret = values.consumerSecret.trim();
  const errors: ProviderIdErrors = {
    appId: validateAppId(kind, appId),
    consumerSecret:
      kind === 'twitter' && appId !== loadedAppId && !consumerSecret
        ? 'Enter the consumer secret that belongs to this consumer key.'
        : undefined,
  };

  function save(): void {
    setHasSubmitted(true);
    if (errors.appId || errors.consumerSecret) return;
    if (appId === loadedAppId && !consumerSecret) {
      onDismiss();
      return;
    }
    updateAppId.mutate(
      {
        ...(appId === loadedAppId ? {} : { appId }),
        ...(consumerSecret ? { consumerSecret } : {}),
        loadedAppId,
      },
      {
        onSuccess: () => {
          notify({ type: 'success', content: `${idLabel} updated.` });
          onDismiss();
        },
        onError: (error) => loaded.reloadAfter(error),
      },
    );
  }

  return (
    <FormModal
      header={`Edit ${idLabel}`}
      saving={updateAppId.isPending}
      error={saveFailure(updateAppId.error, 'Failed to update identity provider')}
      onSave={save}
      onDismiss={onDismiss}
    >
      <AppIdFields
        kind={kind}
        values={values}
        errors={hasSubmitted ? errors : {}}
        secretDescription="Leave this field empty to keep the current consumer secret."
        secretPlaceholder="Enter a new consumer secret"
        onChange={(changes) => setValues((current) => ({ ...current, ...changes }))}
      />
      {loaded.hasChanged && (
        <ChangedElsewhereAlert setting={idLabel}>
          It is {loadedAppId || 'removed'} now. Save again to replace it with yours, or cancel to
          keep it.
        </ChangedElsewhereAlert>
      )}
    </FormModal>
  );
}
