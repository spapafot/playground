import SpaceBetween from '@cloudscape-design/components/space-between';
import type { Dispatch, SetStateAction } from 'react';

import type { PolicyEdit } from '../policy-edit';
import type { SecretDetail } from '../secretsmanager-types';
import { SampleCodeContainer } from './SampleCodeContainer';
import type { SecretRestrictions } from './secret-restrictions';
import { SecretPermissionsContainer } from './SecretPermissionsContainer';
import { SecretValueContainer } from './SecretValueContainer';

interface OverviewTabProps {
  secret: SecretDetail;
  restrictions: SecretRestrictions;
  canReadPolicy: boolean;
  policyEdit: PolicyEdit | null;
  onPolicyEditChange: Dispatch<SetStateAction<PolicyEdit | null>>;
}

export function OverviewTab({
  secret,
  restrictions,
  canReadPolicy,
  policyEdit,
  onPolicyEditChange,
}: OverviewTabProps) {
  return (
    <SpaceBetween size="l">
      <SecretValueContainer secret={secret} restrictions={restrictions} />
      <SecretPermissionsContainer
        secret={secret}
        restrictions={restrictions}
        canReadPolicy={canReadPolicy}
        edit={policyEdit}
        onEditChange={onPolicyEditChange}
      />
      <SampleCodeContainer secretName={secret.name} />
    </SpaceBetween>
  );
}
