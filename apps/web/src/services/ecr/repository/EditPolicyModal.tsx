import { useNotifications, useReportError } from '../../../shell/notifications';
import { ChangedPolicyAlert } from '../ChangedPolicyAlert';
import { indentJson } from '../ecr-format';
import { ecrQueryKeys, useSavePolicy } from '../ecr-queries';
import { policyTextError } from '../policy-text';
import { PolicyEditorModal } from '../PolicyEditorModal';
import { useLoadedState } from '../use-loaded-state';

interface EditPolicyModalProps {
  repositoryName: string;
  policy: string | null;
  onDismiss: () => void;
}

/** A policy to start from when the repository has none: pull access for this account. */
const STARTER_POLICY = JSON.stringify(
  {
    Version: '2012-10-17',
    Statement: [
      {
        Sid: 'AllowPull',
        Effect: 'Allow',
        Principal: { AWS: 'arn:aws:iam::000000000000:root' },
        Action: ['ecr:BatchGetImage', 'ecr:GetDownloadUrlForLayer'],
      },
    ],
  },
  null,
  2,
);

/** Built without a capture. Mount it only while it is open. */
export function EditPolicyModal({ repositoryName, policy, onDismiss }: EditPolicyModalProps) {
  const { notify } = useNotifications();
  const reportError = useReportError();
  const savePolicy = useSavePolicy(repositoryName);
  const {
    state: loaded,
    hasChanged,
    reloadAfter,
  } = useLoadedState(ecrQueryKeys.policy(repositoryName), policy);

  function save(text: string): void {
    const input = { policy: text, loaded };
    savePolicy.mutate(input, {
      onSuccess: () => {
        notify({
          type: 'success',
          content: `Successfully updated the policy of ${repositoryName}.`,
        });
        onDismiss();
      },
      onError: (error) => {
        if (!reloadAfter(error)) reportError(error, 'Failed to save policy');
      },
    });
  }

  return (
    <PolicyEditorModal
      title="Edit policy JSON"
      editorLabel="Repository policy"
      initialText={policy ? indentJson(policy) : STARTER_POLICY}
      isSaving={savePolicy.isPending}
      validate={policyTextError}
      onSave={save}
      onDismiss={onDismiss}
      notice={
        hasChanged && <ChangedPolicyAlert policyName="repository policy" storedPolicy={loaded} />
      }
    />
  );
}
