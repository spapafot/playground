import Button from '@cloudscape-design/components/button';
import SpaceBetween from '@cloudscape-design/components/space-between';
import StatusIndicator from '@cloudscape-design/components/status-indicator';
import { type ReactNode, useState } from 'react';

import { CopyableValue } from '../../../../components/CopyableValue';
import { useClientSecret } from '../applications-queries';

const SECRET_MASK = '•'.repeat(24);

/** The secret is read only while it is shown. */
export function ClientSecretValue({ poolId, clientId }: { poolId: string; clientId: string }) {
  const [isShown, setIsShown] = useState(false);
  const secret = useClientSecret(poolId, clientId, isShown);

  function renderSecret(): ReactNode {
    // An element, as SpaceBetween gives a bare text no key
    if (!isShown) return <span>{SECRET_MASK}</span>;
    if (secret.error) {
      return (
        <StatusIndicator type="error">
          Failed to load the client secret: {secret.error.message}
        </StatusIndicator>
      );
    }
    return secret.data ? (
      <CopyableValue label="Client secret" value={secret.data} />
    ) : (
      <StatusIndicator type="loading">Loading client secret</StatusIndicator>
    );
  }

  return (
    <SpaceBetween size="xxs">
      {renderSecret()}
      <Button variant="inline-link" onClick={() => setIsShown((shown) => !shown)}>
        {isShown ? 'Hide client secret' : 'Show client secret'}
      </Button>
    </SpaceBetween>
  );
}
