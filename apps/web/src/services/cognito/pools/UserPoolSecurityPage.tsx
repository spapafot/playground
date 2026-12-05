import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import ContentLayout from '@cloudscape-design/components/content-layout';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useNavigate, useParams } from 'react-router-dom';

import { CopyableValue } from '../../../components/CopyableValue';
import { InfoLink } from '../../../components/InfoLink';
import { EMPTY_VALUE } from '../../../config';
import type { UserPoolDetail } from '../cognito-types';
import { PoolContent } from './PoolContent';
import { poolsPaths } from './pools-paths';

const KEY_TYPE_NAMES: Record<UserPoolDetail['keyConfiguration']['keyType'], string> = {
  AWS_OWNED_KEY: 'AWS owned key',
  CUSTOMER_MANAGED_KEY: 'Customer managed key',
};

function formatDeletionProtection(value: UserPoolDetail['deletionProtection']): string {
  return value === 'ACTIVE' ? 'Active' : 'Inactive';
}

function DeletionProtectionContainer({ pool }: { pool: UserPoolDetail }) {
  const navigate = useNavigate();
  return (
    <Container
      header={
        <Header
          variant="h2"
          info={<InfoLink topic="Deletion protection" />}
          description="When deletion protection is active, the user pool can't be deleted."
          actions={
            <Button
              ariaLabel="Edit deletion protection"
              onClick={() => navigate(poolsPaths.editDeletionProtection(pool.id))}
            >
              Edit
            </Button>
          }
        >
          Deletion protection
        </Header>
      }
    >
      <KeyValuePairs
        items={[
          {
            label: 'Deletion protection',
            value: formatDeletionProtection(pool.deletionProtection),
          },
        ]}
      />
    </Container>
  );
}

/**
 * Read-only: changing the key needs a KMS key, and Playground has no KMS client to create or
 * pick one with.
 */
function EncryptionAtRestContainer({ pool }: { pool: UserPoolDetail }) {
  const { keyType, kmsKeyArn } = pool.keyConfiguration;
  return (
    <Container
      header={
        <Header
          variant="h2"
          info={<InfoLink topic="Encryption at rest" />}
          description="Cognito encrypts user pool data at rest with this key."
        >
          Encryption at rest
        </Header>
      }
    >
      <KeyValuePairs
        columns={2}
        items={[
          { label: 'Encryption key type', value: KEY_TYPE_NAMES[keyType] },
          {
            label: 'KMS key ARN',
            value: kmsKeyArn ? (
              <CopyableValue label="KMS key ARN" value={kmsKeyArn} />
            ) : (
              EMPTY_VALUE
            ),
          },
        ]}
      />
    </Container>
  );
}

export function UserPoolSecurityPage() {
  const { poolId = '' } = useParams();
  return (
    <ContentLayout
      header={
        <Header variant="h1" info={<InfoLink topic="User pool security" />}>
          User pool security
        </Header>
      }
    >
      <PoolContent poolId={poolId}>
        {(pool) => (
          <SpaceBetween size="l">
            <DeletionProtectionContainer pool={pool} />
            <EncryptionAtRestContainer pool={pool} />
          </SpaceBetween>
        )}
      </PoolContent>
    </ContentLayout>
  );
}
