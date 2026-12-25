import { useState } from 'react';

import { FormModal } from '../../../components/FormModal';
import { useNotifications } from '../../../shell/notifications';
import { updateFailure } from '../components/update-failure';
import { parseReturnUrls, returnUrlsError } from './identity-form';
import { useUpdateWorkloadIdentity } from './identity-queries';
import type { WorkloadIdentity } from './identity-types';
import { ReturnUrlsField } from './ReturnUrlsField';

interface EditWorkloadIdentityModalProps {
  identity: WorkloadIdentity;
  onDismiss: () => void;
}

function hasSameEntries(first: readonly string[], second: readonly string[]): boolean {
  return first.length === second.length && first.every((entry) => second.includes(entry));
}

/**
 * Built without a capture. The API applies only the URLs that were added or removed here, so one
 * added elsewhere stays. Mount it only while it is open.
 */
export function EditWorkloadIdentityModal({ identity, onDismiss }: EditWorkloadIdentityModalProps) {
  const { notify } = useNotifications();
  const updateIdentity = useUpdateWorkloadIdentity(identity.name);
  // The page reads the identity again meanwhile, and a URL added elsewhere is not one to remove
  const [loaded] = useState(identity.allowedReturnUrls);
  const [text, setText] = useState(() => loaded.join('\n'));
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const errorText = returnUrlsError(text);

  function save(): void {
    setHasSubmitted(true);
    if (errorText) return;
    const allowedReturnUrls = parseReturnUrls(text);
    if (hasSameEntries(allowedReturnUrls, loaded)) {
      onDismiss();
      return;
    }
    updateIdentity.mutate(
      { allowedReturnUrls, loaded },
      {
        onSuccess: () => {
          notify({ type: 'success', content: `Workload identity ${identity.name} updated.` });
          onDismiss();
        },
      },
    );
  }

  const { error } = updateIdentity;
  return (
    <FormModal
      header="Edit workload identity"
      saving={updateIdentity.isPending}
      error={error ? updateFailure(error, `workload identity ${identity.name}`) : undefined}
      onSave={save}
      onDismiss={onDismiss}
    >
      <ReturnUrlsField
        value={text}
        onChange={setText}
        errorText={hasSubmitted ? errorText : undefined}
      />
    </FormModal>
  );
}
