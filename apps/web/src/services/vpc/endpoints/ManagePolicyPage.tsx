import { useState } from 'react';

import { UNCHANGED } from '../components/changed-values';
import { NEW_POLICY_TEXT, type PolicyDraft, validatePolicy } from './endpoint-form';
import { formatPolicy, isFullAccessPolicy } from './endpoint-format';
import { MANAGE_POLICY } from './endpoint-pages';
import type { EndpointSummary } from './endpoints-api';
import { ManageEndpointForm, ManageEndpointPage } from './ManageEndpointPage';
import { PolicyContainer } from './PolicyContainer';

function PolicyForm({ endpoint }: { endpoint: EndpointSummary }) {
  const [policyDocument] = useState(endpoint.policyDocument);
  const [opened] = useState<PolicyDraft>(() => ({
    isCustom: !isFullAccessPolicy(policyDocument),
    text: policyDocument === null ? NEW_POLICY_TEXT : formatPolicy(policyDocument),
  }));
  const [policy, setPolicy] = useState(opened);
  const [showErrors, setShowErrors] = useState(false);
  const error = validatePolicy(policy);
  return (
    <ManageEndpointForm
      endpointId={endpoint.endpointId}
      page={MANAGE_POLICY}
      settingLabel="policy settings"
      toInput={() => {
        setShowErrors(true);
        if (error) return null;
        const toDocument = ({ isCustom, text }: PolicyDraft) => (isCustom ? text : null);
        const document = toDocument(policy);
        return document === toDocument(opened)
          ? UNCHANGED
          : { policy: { document, previous: policyDocument } };
      }}
    >
      <PolicyContainer
        endpointType={endpoint.endpointType}
        policy={policy}
        errorText={showErrors ? error : undefined}
        onChange={setPolicy}
      />
    </ManageEndpointForm>
  );
}

export function ManagePolicyPage() {
  return (
    <ManageEndpointPage page={MANAGE_POLICY}>
      {(endpoint) => <PolicyForm endpoint={endpoint} />}
    </ManageEndpointPage>
  );
}
