import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';

import { CopyableValue } from '../../../../components/CopyableValue';
import { InfoLink } from '../../../../components/InfoLink';
import type { TableDetail } from '../../dynamodb-types';
import { formatEncryptionType } from './GeneralInformationContainer';

const PAIR_COLUMNS = 2;

export function EncryptionContainer({ table }: { table: TableDetail }) {
  const { kmsKeyArn } = table.encryption;

  return (
    <Container
      header={
        <Header
          variant="h2"
          info={<InfoLink topic="Encryption" />}
          description="Provides enhanced security by encrypting all your data at rest using encryption keys stored in AWS Key Management Service."
        >
          Encryption
        </Header>
      }
    >
      <KeyValuePairs
        columns={PAIR_COLUMNS}
        items={[
          { label: 'Key management', value: formatEncryptionType(table) },
          ...(kmsKeyArn
            ? [
                {
                  label: 'KMS key ARN',
                  value: <CopyableValue label="KMS key ARN" value={kmsKeyArn} />,
                },
              ]
            : []),
        ]}
      />
    </Container>
  );
}
