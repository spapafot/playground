import SpaceBetween from '@cloudscape-design/components/space-between';
import type { Dispatch, SetStateAction } from 'react';

import type { PolicyEdit } from '../policy-edit';
import type { SecretDetail } from '../secretsmanager-types';
import { SampleCodeContainer } from './SampleCodeContainer';
import { SecretPermissionsContainer } from './SecretPermissionsContainer';
import { SecretValueContainer } from './SecretValueContainer';

interface OverviewTabProps {
  secret: SecretDetail;
  canReadPolicy: boolean;
  policyEdit: PolicyEdit | null;
  onPolicyEditChange: Dispatch<SetStateAction<PolicyEdit | null>>;
}

export function OverviewTab({
  secret,
  canReadPolicy,
  policyEdit,
  onPolicyEditChange,
}: OverviewTabProps) {
  return (
    <SpaceBetween size="l">
      <SecretValueContainer secret={secret} />
      <SecretPermissionsContainer
        secret={secret}
        canReadPolicy={canReadPolicy}
        edit={policyEdit}
        onEditChange={onPolicyEditChange}
      />
      <SampleCodeContainer secretName={secret.name} />
    </SpaceBetween>
  );
}
