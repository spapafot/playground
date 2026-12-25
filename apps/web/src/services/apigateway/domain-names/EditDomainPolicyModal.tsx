import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import { saveFailure, useLoadedState } from '../../../api/use-loaded-state';
import { ChangedPolicyAlert } from '../../../components/ChangedPolicyAlert';
import { FormModal } from '../../../components/FormModal';
import { JsonEditor } from '../../../components/JsonEditor';
import { useFormFlash } from '../../../shell/use-form-flash';
import { domainNameKeys, useSetDomainNamePolicy } from './domain-names-queries';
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
  const {
    state: loaded,
    hasChanged,
    reloadAfter,
  } = useLoadedState(domainNameKeys.detail('rest', domain.key), domain);
  const [openedWith] = useState(initialPolicy);
  const [policy, setPolicyText] = useState(initialPolicy);
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const policyError = isJsonObject(policy) ? undefined : 'Enter the policy as a JSON object.';

  function save(): void {
    setHasSubmitted(true);
    if (policyError) return;
    if (policy === openedWith && !hasChanged) {
      onDismiss();
      return;
    }
    const input = { policy, loaded: loaded.policy };
    setPolicy.mutate(input, {
      onSuccess: () => {
        flash.reportSuccess(`Successfully updated the resource policy of ${domain.domainName}.`);
        onDismiss();
      },
      onError: (error) => void reloadAfter(error),
    });
  }

  return (
    <FormModal
      size="large"
      header="Edit resource policy"
      saving={setPolicy.isPending}
      error={saveFailure(
        setPolicy.error,
        `Failed to update the resource policy of ${domain.domainName}`,
      )}
      onSave={save}
      onDismiss={onDismiss}
    >
      <SpaceBetween size="l">
        {hasChanged && (
          <ChangedPolicyAlert policyName="resource policy" storedPolicy={loaded.policy} />
        )}
        <JsonEditor
          value={policy}
          ariaLabel="Resource policy"
          errorText={hasSubmitted ? policyError : undefined}
          validate
          onChange={setPolicyText}
        />
      </SpaceBetween>
    </FormModal>
  );
}
