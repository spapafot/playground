import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import type { SecretDetail } from '../secretsmanager-types';
import type { SecretRestrictions } from './secret-restrictions';
import { SecretDetailsContainer } from './SecretDetailsContainer';
import { SecretPermissionsContainer } from './SecretPermissionsContainer';
import { SecretValueContainer } from './SecretValueContainer';

interface OverviewTabProps {
  secret: SecretDetail;
  restrictions: SecretRestrictions;
}

export function OverviewTab({ secret, restrictions }: OverviewTabProps) {
  // Scheduling a deletion refreshes the secret's queries; the policy must not be one of them
  const [isSchedulingDeletion, setIsSchedulingDeletion] = useState(false);

  return (
    <SpaceBetween size="l">
      <SecretDetailsContainer
        secret={secret}
        restrictions={restrictions}
        onSchedulingDeletionChange={setIsSchedulingDeletion}
      />
      <SecretValueContainer secretName={secret.name} restrictions={restrictions} />
      <SecretPermissionsContainer
        secret={secret}
        restrictions={restrictions}
        canReadPolicy={!isSchedulingDeletion}
      />
    </SpaceBetween>
  );
}
