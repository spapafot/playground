import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Modal from '@cloudscape-design/components/modal';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import { JsonEditor } from '../../../components/JsonEditor';
import { useFormFlash } from '../use-form-flash';
import { useSetDomainNamePolicy } from './domain-names-queries';
import type { DomainNameDetail } from './domain-names-types';

function isJsonObject(text: string): boolean {
  try {
    const parsed: unknown = JSON.parse(text);
    return typeof parsed === 'object' && parsed !== null && !Array.isArray(parsed);
  } catch {
    return false;
  }
}

/** Built without a capture: the resource policy of a private domain name. Mount it only while open. */
export function EditDomainPolicyModal({
  domain,
  initialPolicy,
  onDismiss,
}: {
  domain: DomainNameDetail;
  initialPolicy: string;
  onDismiss: () => void;
}) {
  const flash = useFormFlash('apigateway-domain-names-edit-domain-policy-modal');
  const setPolicy = useSetDomainNamePolicy(domain.key);
  const [policy, setPolicyText] = useState(initialPolicy);
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const policyError = isJsonObject(policy) ? undefined : 'Enter the policy as a JSON object.';

  function save(): void {
    setHasSubmitted(true);
    if (policyError) return;
    setPolicy.mutate(policy, {
      onSuccess: () => {
        flash.reportSuccess(`Successfully updated the resource policy of ${domain.domainName}.`);
        onDismiss();
      },
      onError: (error) =>
        flash.reportFailure(error, `Failed to update the resource policy of ${domain.domainName}`),
    });
  }

  return (
    <Modal
      visible
      size="large"
      header="Edit resource policy"
      closeAriaLabel="Close dialog"
      onDismiss={onDismiss}
      footer={
        <Box float="right">
          <SpaceBetween direction="horizontal" size="xs">
            <Button variant="link" onClick={onDismiss}>
              Cancel
            </Button>
            <Button variant="primary" loading={setPolicy.isPending} onClick={save}>
              Save changes
            </Button>
          </SpaceBetween>
        </Box>
      }
    >
      <JsonEditor
        value={policy}
        ariaLabel="Resource policy"
        errorText={hasSubmitted ? policyError : undefined}
        validate
        onChange={setPolicyText}
      />
    </Modal>
  );
}
