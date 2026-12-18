import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table from '@cloudscape-design/components/table';

import { EMPTY_VALUE } from '../../../config';
import { AclTable } from '../acl/AclTable';
import { METADATA_TYPE_LABELS, USER_METADATA_PREFIX } from '../metadata/metadata-draft';
import { formatEncryptionType, formatStorageClass } from '../s3-format';
import type { UploadSettings } from './upload-settings';

const PAIR_COLUMNS = 3;

interface NameValueRow {
  type: string;
  name: string;
  value: string;
}

function toMetadataRows({ metadata }: UploadSettings): NameValueRow[] {
  return [
    ...Object.entries(metadata.system).map(([name, value]) => ({
      type: METADATA_TYPE_LABELS.system,
      name,
      value,
    })),
    ...Object.entries(metadata.user).map(([name, value]) => ({
      type: METADATA_TYPE_LABELS.user,
      name: `${USER_METADATA_PREFIX}${name}`,
      value,
    })),
  ];
}

function toEncryptionItems({ encryption }: UploadSettings) {
  if (!encryption) return [{ label: 'Server-side encryption', value: 'Default of the bucket' }];
  return [
    { label: 'Server-side encryption', value: formatEncryptionType(encryption.type) },
    ...(encryption.kmsKeyId ? [{ label: 'AWS KMS key', value: encryption.kmsKeyId }] : []),
    ...(encryption.type === 'aws:kms'
      ? [{ label: 'Bucket Key', value: encryption.bucketKeyEnabled ? 'Enabled' : 'Disabled' }]
      : []),
  ];
}

interface UploadConfigurationTabProps {
  settings: UploadSettings;
  /** Directory buckets keep no object tags. */
  isDirectoryBucket: boolean;
}

/** "Configuration" of "Upload: status": the settings that all uploaded objects got. */
export function UploadConfigurationTab({
  settings,
  isDirectoryBucket,
}: UploadConfigurationTabProps) {
  const { grants, checksum, storageClass } = settings;
  const tagRows = Object.entries(settings.tags).map(([name, value]) => ({ name, value }));
  return (
    <SpaceBetween size="l">
      <Container header={<Header variant="h2">Properties</Header>}>
        <KeyValuePairs
          columns={PAIR_COLUMNS}
          items={[
            { label: 'Storage class', value: formatStorageClass(storageClass) },
            ...toEncryptionItems(settings),
            { label: 'Checksum function', value: checksum.algorithm },
            { label: 'Precalculated value', value: checksum.value ?? EMPTY_VALUE },
          ]}
        />
      </Container>
      {grants && (
        <Container header={<Header variant="h2">Access control list (ACL)</Header>}>
          <AclTable resourceType="object" acl={{ ownerId: null, grants }} />
        </Container>
      )}
      {!isDirectoryBucket && (
        <Table
          header={<Header variant="h2">Tags</Header>}
          ariaLabels={{ tableLabel: 'Tags' }}
          items={tagRows}
          trackBy="name"
          columnDefinitions={[
            { id: 'key', header: 'Key', cell: (row) => row.name, isRowHeader: true },
            { id: 'value', header: 'Value', cell: (row) => row.value || EMPTY_VALUE },
          ]}
          empty="No tags associated with this resource."
        />
      )}
      <Table
        header={<Header variant="h2">Metadata</Header>}
        ariaLabels={{ tableLabel: 'Metadata' }}
        items={toMetadataRows(settings)}
        trackBy="name"
        columnDefinitions={[
          { id: 'type', header: 'Type', cell: (row) => row.type },
          { id: 'key', header: 'Key', cell: (row) => row.name, isRowHeader: true },
          { id: 'value', header: 'Value', cell: (row) => row.value },
        ]}
        empty="No metadata associated with this resource."
      />
    </SpaceBetween>
  );
}
