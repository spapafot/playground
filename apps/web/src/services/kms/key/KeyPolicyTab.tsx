import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import Modal from '@cloudscape-design/components/modal';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import { JsonBlock } from '../../../components/JsonBlock';
import { JsonEditor } from '../../../components/JsonEditor';
import { LoadingState } from '../../../components/LoadingState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { useNotifications } from '../../../shell/notifications';
import { indentPolicy, policyJsonError } from '../key-policy';
import { useKeyPolicy, usePutKeyPolicy } from '../kms-queries';

interface EditKeyPolicyModalProps {
  keyId: string;
  policy: string;
  onDismiss: () => void;
}

/** Built without a capture. Mount it only while it is open. */
function EditKeyPolicyModal({ keyId, policy, onDismiss }: EditKeyPolicyModalProps) {
  const { notify } = useNotifications();
  const putPolicy = usePutKeyPolicy(keyId);
  const [text, setText] = useState(() => indentPolicy(policy));
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const jsonError = hasSubmitted ? policyJsonError(text) : null;
  // The emulator's refusal (the lockout safety check, for example) stays inside the dialog
  const saveError = putPolicy.error?.message ?? null;

  function save(): void {
    setHasSubmitted(true);
    if (policyJsonError(text) !== null) return;
    putPolicy.mutate(text, {
      onSuccess: () => {
        notify({ type: 'success', content: `Updated the key policy of ${keyId}.` });
        onDismiss();
      },
    });
  }

  return (
    <Modal
      visible
      size="large"
      header="Edit key policy"
      closeAriaLabel="Close dialog"
      onDismiss={onDismiss}
      footer={
        <Box float="right">
          <SpaceBetween direction="horizontal" size="xs">
            <Button variant="link" onClick={onDismiss}>
              Cancel
            </Button>
            <Button variant="primary" loading={putPolicy.isPending} onClick={save}>
              Save changes
            </Button>
          </SpaceBetween>
        </Box>
      }
    >
      <JsonEditor
        value={text}
        onChange={(value) => {
          setText(value);
          putPolicy.reset();
        }}
        ariaLabel="Key policy"
        errorText={jsonError ?? saveError ?? undefined}
      />
    </Modal>
  );
}

interface KeyPolicyTabProps {
  keyId: string;
  /** AWS managed keys show no Edit at all, as captured on aws/sns. */
  viewOnly: boolean;
  /** False on keys pending deletion, which refuse every change. */
  editable: boolean;
}

/** Captured view-only on aws/sns; Edit is built without a capture. */
export function KeyPolicyTab({ keyId, viewOnly, editable }: KeyPolicyTabProps) {
  const { data: policy, error, isPending, refetch } = useKeyPolicy(keyId);
  const [isEditing, setIsEditing] = useState(false);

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
    return <JsonBlock text={indentPolicy(policy)} label="Key policy" showCopyButton />;
  }

  return (
    <>
      <Container
        header={
          <Header
            variant="h2"
            actions={
              viewOnly ? undefined : (
                <Button
                  disabled={!editable || isPending || !!error}
                  onClick={() => setIsEditing(true)}
                >
                  Edit
                </Button>
              )
            }
          >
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
