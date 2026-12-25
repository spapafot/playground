import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import { saveFailure, useLoadedState } from '../../../api/use-loaded-state';
import { ChangedPolicyAlert } from '../../../components/ChangedPolicyAlert';
import { FormModal } from '../../../components/FormModal';
import { JsonBlock } from '../../../components/JsonBlock';
import { JsonEditor } from '../../../components/JsonEditor';
import { LoadingState } from '../../../components/LoadingState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { useNotifications } from '../../../shell/notifications';
import { isSameJson } from '../../../utils/json';
import { indentPolicy, policyJsonError, readDefaultKeyPolicy } from '../key-policy';
import { kmsQueryKeys, useKeyPolicy, usePutKeyPolicy } from '../kms-queries';
import { DefaultKeyPolicyView } from './DefaultKeyPolicyView';

interface EditKeyPolicyModalProps {
  keyId: string;
  policy: string;
  onDismiss: () => void;
}

/** Built without a capture. Mount it only while it is open. */
function EditKeyPolicyModal({ keyId, policy, onDismiss }: EditKeyPolicyModalProps) {
  const { notify } = useNotifications();
  const putPolicy = usePutKeyPolicy(keyId);
  const {
    state: loaded,
    hasChanged,
    reloadAfter,
  } = useLoadedState(kmsQueryKeys.policy(keyId), policy);
  const [text, setText] = useState(() => indentPolicy(policy));
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const jsonError = hasSubmitted ? policyJsonError(text) : null;

  function save(): void {
    setHasSubmitted(true);
    if (policyJsonError(text) !== null) return;
    if (isSameJson(text, loaded)) {
      onDismiss();
      return;
    }
    const input = { policy: text, loaded };
    putPolicy.mutate(input, {
      onSuccess: () => {
        notify({ type: 'success', content: `Updated the key policy of ${keyId}.` });
        onDismiss();
      },
      onError: (error) => void reloadAfter(error),
    });
  }

  return (
    <FormModal
      size="large"
      header="Edit key policy"
      saving={putPolicy.isPending}
      // The emulator's refusal (the lockout safety check, for example) stays inside the dialog
      error={saveFailure(putPolicy.error, 'Failed to update the key policy')}
      onSave={save}
      onDismiss={onDismiss}
    >
      <SpaceBetween size="m">
        {hasChanged && <ChangedPolicyAlert policyName="key policy" storedPolicy={loaded} />}
        <JsonEditor
          value={text}
          onChange={(value) => {
            setText(value);
            putPolicy.reset();
          }}
          ariaLabel="Key policy"
          errorText={jsonError ?? undefined}
        />
      </SpaceBetween>
    </FormModal>
  );
}

interface KeyPolicyTabProps {
  keyId: string;
  /** AWS managed keys show no Edit at all, as captured on aws/sns. */
  viewOnly: boolean;
  /** False on keys pending deletion, which refuse every change. */
  editable: boolean;
}

type PolicyView = 'default' | 'policy';

/**
 * Captured view-only on aws/sns. Edit and the default view of a customer managed key's policy
 * are built without a capture: a policy the create wizard wrote opens in the default view.
 */
export function KeyPolicyTab({ keyId, viewOnly, editable }: KeyPolicyTabProps) {
  const { data: policy, error, isPending, refetch } = useKeyPolicy(keyId);
  const [isEditing, setIsEditing] = useState(false);
  const [chosenView, setChosenView] = useState<PolicyView>('default');
  const defaultPolicy = viewOnly || policy === undefined ? null : readDefaultKeyPolicy(policy);
  // A policy edited away from the default shape can only be shown as JSON
  const view: PolicyView = defaultPolicy === null ? 'policy' : chosenView;

  function renderContent() {
    if (error) {
      return (
        <ResourceErrorAlert
          error={error}
          resourceLabel="key policy"
          onRetry={() => void refetch()}
        />
      );
    }
    if (isPending) return <LoadingState text="Loading key policy" />;
    if (view === 'default' && defaultPolicy) {
      return (
        <DefaultKeyPolicyView
          keyId={keyId}
          policy={defaultPolicy}
          policyText={policy}
          editable={editable}
        />
      );
    }
    return <JsonBlock text={indentPolicy(policy)} label="Key policy" showCopyButton />;
  }

  function renderActions() {
    if (viewOnly) return undefined;
    if (view === 'default') {
      return <Button onClick={() => setChosenView('policy')}>Switch to policy view</Button>;
    }
    return (
      <SpaceBetween direction="horizontal" size="xs">
        {defaultPolicy && (
          <Button onClick={() => setChosenView('default')}>Switch to default view</Button>
        )}
        <Button disabled={!editable || isPending || !!error} onClick={() => setIsEditing(true)}>
          Edit
        </Button>
      </SpaceBetween>
    );
  }

  return (
    <>
      <Container
        header={
          <Header variant="h2" actions={renderActions()}>
            Key policy
          </Header>
        }
      >
        {renderContent()}
      </Container>
      {isEditing && policy !== undefined && (
        <EditKeyPolicyModal keyId={keyId} policy={policy} onDismiss={() => setIsEditing(false)} />
      )}
    </>
  );
}
