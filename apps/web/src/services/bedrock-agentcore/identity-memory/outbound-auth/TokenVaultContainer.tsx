import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import { useState } from 'react';

import { CopyableValue } from '../../../../components/CopyableValue';
import { LoadingState } from '../../../../components/LoadingState';
import { ResourceErrorAlert } from '../../../../components/ResourceErrorAlert';
import { formatDateTime } from '../../../../utils/format';
import { formatKeyType } from '../identity-memory-format';
import { useTokenVault } from '../identity-memory-queries';
import { EditTokenVaultModal } from './EditTokenVaultModal';

/** The console shows the token vault date to the minute: "November 20, 2026, 18:19 (UTC+03:00)". */
function formatDateTimeToMinute(isoDate: string | null | undefined): string {
  return formatDateTime(isoDate).replace(/(\d{1,2}:\d{2}):\d{2}/, '$1');
}

/** "KMS key (Token vault) - optional" from 10-outbound-auth.html. */
export function TokenVaultContainer() {
  const { data: tokenVault, error, isPending, refetch } = useTokenVault();
  const [isEditing, setIsEditing] = useState(false);

  function renderContent() {
    if (error) {
      return (
        <ResourceErrorAlert
          error={error}
          resourceLabel="the token vault"
          onRetry={() => void refetch()}
        />
      );
    }
    if (isPending) return <LoadingState text="Loading token vault" />;
    const items = [
      { label: 'Key type', value: formatKeyType(tokenVault.keyType) },
      ...(tokenVault.kmsKeyArn
        ? [
            {
              label: 'AWS KMS key ARN',
              value: <CopyableValue label="AWS KMS key ARN" value={tokenVault.kmsKeyArn} />,
            },
          ]
        : []),
      { label: 'Last updated', value: formatDateTimeToMinute(tokenVault.lastModifiedAt) },
    ];
    return <KeyValuePairs columns={3} items={items} />;
  }

  return (
    <Container
      header={
        <Header
          variant="h2"
          actions={
            <Button disabled={!tokenVault} onClick={() => setIsEditing(true)}>
              Edit
            </Button>
          }
          description="Your token vault is encrypted by default with a key that AWS owns and manages for you at a token vault level. To choose a different key, customize your encryption settings."
        >
          KMS key (Token vault){' '}
          <Box variant="span" fontWeight="normal">
            - <i>optional</i>
          </Box>
        </Header>
      }
    >
      {renderContent()}
      {isEditing && tokenVault && (
        <EditTokenVaultModal tokenVault={tokenVault} onDismiss={() => setIsEditing(false)} />
      )}
    </Container>
  );
}
