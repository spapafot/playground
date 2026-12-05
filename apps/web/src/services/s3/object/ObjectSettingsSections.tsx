import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';

import { InfoLink } from '../../../components/InfoLink';
import { formatEncryptionType, formatStorageClass } from '../s3-format';
import type { ObjectDetail } from '../s3-types';

/** Editing object settings is not backed by the emulator API, so "Edit" stays disabled. */
function DisabledEditButton({ settingName }: { settingName: string }) {
  return (
    <Button disabled ariaLabel={`Edit ${settingName}`}>
      Edit
    </Button>
  );
}

export function StorageClassSection({ object }: { object: ObjectDetail }) {
  return (
    <Container
      header={
        <Header
          variant="h2"
          description={
            'Amazon S3 offers a range of storage classes designed for different use cases.'
          }
          actions={<DisabledEditButton settingName="Storage class" />}
        >
          Storage class
        </Header>
      }
    >
      <KeyValuePairs
        items={[{ label: 'Storage class', value: formatStorageClass(object.storageClass) }]}
      />
    </Container>
  );
}

export function ObjectEncryptionSection({ object }: { object: ObjectDetail }) {
  return (
    <Container
      header={
        <Header
          variant="h2"
          info={<InfoLink topic="Server-side encryption settings" />}
          description="Server-side encryption protects data at rest."
          actions={<DisabledEditButton settingName="Server-side encryption settings" />}
        >
          Server-side encryption settings
        </Header>
      }
    >
      <KeyValuePairs
        items={[
          {
            label: 'Encryption type',
            info: <InfoLink topic="Encryption type" />,
            value: formatEncryptionType(object.serverSideEncryption),
          },
        ]}
      />
    </Container>
  );
}
