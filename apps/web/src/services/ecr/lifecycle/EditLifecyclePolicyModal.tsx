import { useNotifications } from '../../../shell/notifications';
import { ChangedPolicyAlert } from '../../../components/ChangedPolicyAlert';
import { indentJson } from '../../../utils/json';
import { policyTextError } from '../policy-text';
import { PolicyEditorModal } from '../PolicyEditorModal';
import { saveFailure, useLoadedState } from '../../../api/use-loaded-state';
import {
  lifecycleRulesOf,
  newLifecycleRuleValues,
  toLifecyclePolicyText,
  toLifecycleRule,
} from './lifecycle-model';
import { lifecyclePolicyKey, useSaveLifecyclePolicy } from './lifecycle-queries';

interface EditLifecyclePolicyModalProps {
  repositoryName: string;
  policy: string | null;
  onDismiss: () => void;
}

const STARTER_POLICY = toLifecyclePolicyText([toLifecycleRule(newLifecycleRuleValues([]))]);

function validateLifecyclePolicyText(text: string): string | null {
  const textError = policyTextError(text);
  if (textError) return textError;
  return lifecycleRulesOf(text).length > 0
    ? null
    : 'The policy needs at least one rule in "rules".';
}

/** The whole policy document. Mount it only while it is open. */
export function EditLifecyclePolicyModal({
  repositoryName,
  policy,
  onDismiss,
}: EditLifecyclePolicyModalProps) {
  const { notify } = useNotifications();
  const savePolicy = useSaveLifecyclePolicy(repositoryName);
  const {
    state: loaded,
    hasChanged,
    reloadAfter,
  } = useLoadedState(lifecyclePolicyKey(repositoryName), policy);

  function save(text: string): void {
    const input = { policy: text, loaded };
    savePolicy.mutate(input, {
      onSuccess: () => {
        notify({
          type: 'success',
          content: `The lifecycle policy of ${repositoryName} was saved.`,
        });
        onDismiss();
      },
      onError: (error) => void reloadAfter(error),
    });
  }

  return (
    <PolicyEditorModal
      title="Edit lifecycle policy JSON"
      editorLabel="Lifecycle policy"
      initialText={policy ? indentJson(policy) : STARTER_POLICY}
      isSaving={savePolicy.isPending}
      error={saveFailure(savePolicy.error, 'Failed to save lifecycle policy')}
      validate={validateLifecyclePolicyText}
      onSave={save}
      onDismiss={onDismiss}
      notice={
        hasChanged && <ChangedPolicyAlert policyName="lifecycle policy" storedPolicy={loaded} />
      }
    />
  );
}
