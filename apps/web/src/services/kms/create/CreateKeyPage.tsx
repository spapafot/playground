import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { useNotifications, useReportError } from '../../../shell/notifications';
import { kmsPaths } from '../kms-paths';
import { TAKEN_ALIAS_MESSAGE } from '../kms-validation';
import { useCreateKey } from '../kms-queries';
import { buildCreateKeyInput, createDefaultValues, type CreateKeyValues } from './create-key-model';
import { CreateKeyWizard, type RejectedAlias } from './CreateKeyWizard';

const HTTP_CONFLICT = 409;

export function CreateKeyPage() {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const createKey = useCreateKey();
  const [initialValues] = useState(createDefaultValues);
  const [rejectedAlias, setRejectedAlias] = useState<RejectedAlias | null>(null);

  function submit(values: CreateKeyValues): void {
    const input = buildCreateKeyInput(values);
    createKey.mutate(input, {
      onSuccess: (key) => {
        notify({
          type: 'success',
          content: `Your AWS KMS key was created with alias ${input.alias} and key ID ${key.keyId}.`,
        });
        navigate(kmsPaths.customerKey(key.keyId));
      },
      onError: (error) => {
        // The API checks the alias before it creates the key, so no key was left behind
        if (error.status === HTTP_CONFLICT) {
          setRejectedAlias({ alias: input.alias, message: TAKEN_ALIAS_MESSAGE });
          return;
        }
        reportError(error, 'Failed to create key');
      },
    });
  }

  return (
    <CreateKeyWizard
      initialValues={initialValues}
      isSubmitting={createKey.isPending}
      rejectedAlias={rejectedAlias}
      onSubmit={submit}
      onCancel={() => navigate(kmsPaths.customerKeys)}
    />
  );
}
