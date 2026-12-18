import Alert from '@cloudscape-design/components/alert';
import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs, {
  type KeyValuePairsProps,
} from '@cloudscape-design/components/key-value-pairs';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { CopyableValue } from '../../../components/CopyableValue';
import { InfoLink } from '../../../components/InfoLink';
import { EMPTY_VALUE } from '../../../config';
import { formatDateTime } from '../../../utils/format';
import { SSE_KMS, SSE_S3 } from '../encryption/encryption-draft';
import { ENCRYPTION_DESCRIPTION } from '../encryption/ObjectEncryptionFields';
import { formatEncryptionType, formatStorageClass } from '../s3-format';
import type { ObjectDetail, ObjectRef } from '../s3-types';
import { isArchived } from '../storage-class/storage-classes';
import { STORAGE_CLASS_DESCRIPTION } from '../storage-class/StorageClassTable';
import { ObjectEditButton } from './ObjectEditButton';

const PAIR_COLUMNS = 3;
const CHECKSUM_TYPE_LABELS: Record<string, string> = {
  FULL_OBJECT: 'Full object',
  COMPOSITE: 'Composite',
};

export interface ObjectSectionProps {
  bucketName: string;
  objectRef: ObjectRef;
  object: ObjectDetail;
}

function formatRestoration({ restore }: ObjectDetail): string {
  if (!restore) return EMPTY_VALUE;
  return restore.isOngoing ? 'In progress' : 'Complete';
}

export function StorageClassSection(props: ObjectSectionProps) {
  const { object } = props;
  const isInArchive = isArchived(object.storageClass);
  const restorationItems = [
    { label: 'Restoration status', value: formatRestoration(object) },
    {
      label: 'Restoration expiry date',
      value: formatDateTime(object.restore?.expiresAt),
    },
  ];
  return (
    <Container
      header={
        <Header
          variant="h2"
          description={STORAGE_CLASS_DESCRIPTION}
          actions={
            <ObjectEditButton {...props} actionId="storageclass" settingName="Storage class" />
          }
        >
          Storage class
        </Header>
      }
    >
      <SpaceBetween size="m">
        {isInArchive && !object.restore && (
          <Alert
            type="info"
            action={
              <ObjectEditButton
                {...props}
                actionId="restore"
                settingName="object"
                text="Initiate restore"
                editsVersions
              />
            }
          >
            This object is stored in the {formatStorageClass(object.storageClass)} storage class. In
            order to access the object, you must first restore it.
          </Alert>
        )}
        <KeyValuePairs
          columns={PAIR_COLUMNS}
          items={[
            { label: 'Storage class', value: formatStorageClass(object.storageClass) },
            ...(isInArchive ? restorationItems : []),
          ]}
        />
      </SpaceBetween>
    </Container>
  );
}

export function ObjectEncryptionSection(props: ObjectSectionProps) {
  const { encryption } = props.object;
  const type = encryption?.type ?? SSE_S3;
  const items: KeyValuePairsProps.Item[] = [
    {
      label: 'Encryption type',
      info: <InfoLink topic="Encryption type" />,
      value: formatEncryptionType(type),
    },
  ];
  if (encryption?.kmsKeyId) {
    items.push({
      label: 'Encryption key ARN',
      value: <CopyableValue label="Encryption key ARN" value={encryption.kmsKeyId} />,
    });
  }
  if (type === SSE_KMS) {
    items.push({
      label: 'Bucket Key',
      value: encryption?.bucketKeyEnabled ? 'Enabled' : 'Disabled',
    });
  }
  return (
    <Container
      header={
        <Header
          variant="h2"
          info={<InfoLink topic="Server-side encryption settings" />}
          description={ENCRYPTION_DESCRIPTION}
          actions={
            <ObjectEditButton
              {...props}
              actionId="encryption"
              settingName="Server-side encryption settings"
            />
          }
        >
          Server-side encryption settings
        </Header>
      }
    >
      <KeyValuePairs columns={PAIR_COLUMNS} items={items} />
    </Container>
  );
}

export function ChecksumsSection({ object: { checksum } }: Pick<ObjectSectionProps, 'object'>) {
  const type = checksum?.type ?? '';
  return (
    <Container
      header={
        <Header
          variant="h2"
          description="Checksums are used for data integrity verification of new objects."
        >
          Checksums
        </Header>
      }
    >
      <KeyValuePairs
        columns={PAIR_COLUMNS}
        items={[
          { label: 'Checksum function', value: checksum?.algorithm ?? EMPTY_VALUE },
          {
            label: 'Checksum type',
            value: (CHECKSUM_TYPE_LABELS[type] ?? type) || EMPTY_VALUE,
          },
          { label: 'Checksum value', value: checksum?.value ?? EMPTY_VALUE },
        ]}
      />
    </Container>
  );
}
