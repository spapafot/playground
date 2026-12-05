import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Modal from '@cloudscape-design/components/modal';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import { JsonEditor } from '../../../components/JsonEditor';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { indentJson } from '../ecr-format';
import { useSetPolicy } from '../ecr-queries';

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

function policyError(text: string): string | null {
  try {
    const value: unknown = JSON.parse(text);
    return typeof value === 'object' && value !== null && !Array.isArray(value)
      ? null
      : 'The policy must be a JSON object.';
  } catch {
    return 'The policy is not valid JSON.';
  }
}

/** Built without a capture. Mount it only while it is open. */
export function EditPolicyModal({ repositoryName, policy, onDismiss }: EditPolicyModalProps) {
  const { notify } = useNotifications();
  const reportError = useReportError();
  const setPolicy = useSetPolicy(repositoryName);
  const [text, setText] = useState(() => (policy ? indentJson(policy) : STARTER_POLICY));
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const error = hasSubmitted ? policyError(text) : null;

  function save(): void {
    setHasSubmitted(true);
    if (policyError(text) !== null) return;
    setPolicy.mutate(text, {
      onSuccess: () => {
        notify({
          type: 'success',
          content: `Successfully updated the policy of ${repositoryName}.`,
        });
        onDismiss();
      },
      onError: (failure) => reportError(failure, 'Failed to save policy'),
    });
  }

  return (
    <Modal
      visible
      size="large"
      header="Edit policy JSON"
      closeAriaLabel="Close dialog"
      onDismiss={onDismiss}
      footer={
        <Box float="right">
          <SpaceBetween direction="horizontal" size="xs">
            <Button variant="link" onClick={onDismiss}>
              Cancel
            </Button>
            <Button variant="primary" loading={setPolicy.isPending} onClick={save}>
              Save
            </Button>
          </SpaceBetween>
        </Box>
      }
    >
      <JsonEditor
        value={text}
        onChange={setText}
        ariaLabel="Repository policy"
        errorText={error ?? undefined}
      />
    </Modal>
  );
}
