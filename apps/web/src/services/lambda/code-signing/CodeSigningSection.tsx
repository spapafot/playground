import { useState } from 'react';

import { RouterLink } from '../../../components/RouterLink';
import { EMPTY_VALUE } from '../../../config';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { ConfirmModal } from '../components/ConfirmModal';
import { QueryState } from '../components/QueryState';
import { SettingsContainer } from '../components/SettingsContainer';
import { lambdaPaths } from '../lambda-paths';
import { useFunctionCodeSigningConfig, useSetFunctionCodeSigningConfig } from './code-signing-api';

/** Configuration > Code signing. */
export function CodeSigningSection({ functionName }: { functionName: string }) {
  const { notify } = useNotifications();
  const reportError = useReportError();
  const query = useFunctionCodeSigningConfig(functionName);
  const setConfig = useSetFunctionCodeSigningConfig(functionName);
  const [isRemoving, setIsRemoving] = useState(false);

  function remove(): void {
    setConfig.mutate(null, {
      onSuccess: () =>
        notify({
          type: 'success',
          content: `The code signing configuration was removed from ${functionName}.`,
        }),
      onError: (error) => reportError(error, 'Failed to remove the code signing configuration'),
      onSettled: () => setIsRemoving(false),
    });
  }

  return (
    <QueryState query={query} resourceLabel="code signing configuration">
      {(config) => (
        <>
          <SettingsContainer
            title="Code signing configuration"
            description="Use code signing to make sure that only trusted code runs in your Lambda function."
            editHref={lambdaPaths.editCodeSigning(functionName)}
            onRemove={config ? () => setIsRemoving(true) : undefined}
            items={[
              {
                label: 'Code signing configuration',
                value: config ? (
                  <RouterLink href={lambdaPaths.codeSigningConfig(config.arn)}>
                    {config.id}
                  </RouterLink>
                ) : (
                  EMPTY_VALUE
                ),
              },
              { label: 'Description', value: config?.description || EMPTY_VALUE },
              {
                label: 'Signature validation policy',
                value: config?.untrustedArtifactPolicy ?? EMPTY_VALUE,
              },
            ]}
          />
          {isRemoving && (
            <ConfirmModal
              title="Remove code signing configuration"
              confirmLabel="Remove"
              loading={setConfig.isPending}
              onConfirm={remove}
              onDismiss={() => setIsRemoving(false)}
            >
              Lambda stops checking the signature of code that you deploy to {functionName}.
            </ConfirmModal>
          )}
        </>
      )}
    </QueryState>
  );
}
