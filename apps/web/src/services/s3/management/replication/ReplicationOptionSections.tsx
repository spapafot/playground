import Checkbox from '@cloudscape-design/components/checkbox';
import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { KmsKeyField } from '../../../../components/KmsKeyField';
import { AWS_MANAGED_KEY } from '../../encryption/encryption-draft';
import {
  STORAGE_CLASS_DESCRIPTION,
  StorageClassTable,
} from '../../storage-class/StorageClassTable';
import { canReplicateDeleteMarkers } from './replication-draft';
import type { ReplicationSectionProps } from './replication-section-props';

export function ReplicaEncryptionSection({ draft, onChange, errors }: ReplicationSectionProps) {
  return (
    <Container
      header={
        <Header variant="h2" description="Server-side encryption protects data at rest.">
          Encryption
        </Header>
      }
    >
      <SpaceBetween size="l">
        <Checkbox
          checked={draft.replicatesKmsObjects}
          description={
            'You can use replication for SSE-KMS and DSSE-KMS encrypted objects. Without this, ' +
            'objects encrypted with AWS KMS are not replicated.'
          }
          onChange={({ detail }) => onChange({ replicatesKmsObjects: detail.checked })}
        >
          Replicate objects encrypted with AWS Key Management Service (AWS KMS)
        </Checkbox>
        {draft.replicatesKmsObjects && (
          <KmsKeyField
            label="AWS KMS key for encrypting destination objects"
            value={draft.replicaKmsKeyId}
            awsManagedKey={AWS_MANAGED_KEY}
            errorText={errors?.replicaKmsKeyId}
            onChange={(replicaKmsKeyId) => onChange({ replicaKmsKeyId })}
          />
        )}
      </SpaceBetween>
    </Container>
  );
}

export function ReplicaStorageClassSection({ draft, onChange }: ReplicationSectionProps) {
  return (
    <Container
      header={
        <Header variant="h2" description={STORAGE_CLASS_DESCRIPTION}>
          Destination storage class
        </Header>
      }
    >
      <SpaceBetween size="l">
        <Checkbox
          checked={draft.changesStorageClass}
          onChange={({ detail }) => onChange({ changesStorageClass: detail.checked })}
        >
          Change the storage class for the replicated objects
        </Checkbox>
        {draft.changesStorageClass && (
          <StorageClassTable
            isContainer={false}
            value={draft.storageClass}
            onChange={(storageClass) => onChange({ storageClass })}
          />
        )}
      </SpaceBetween>
    </Container>
  );
}

export function AdditionalOptionsSection({ draft, onChange }: ReplicationSectionProps) {
  const canReplicateMarkers = canReplicateDeleteMarkers(draft);
  return (
    <Container header={<Header variant="h2">Additional replication options</Header>}>
      <SpaceBetween size="m">
        <Checkbox
          checked={draft.replicationTimeControl}
          description={
            'Replication Time Control replicates 99.99% of new objects within 15 minutes and ' +
            'includes replication metrics.'
          }
          onChange={({ detail }) => onChange({ replicationTimeControl: detail.checked })}
        >
          Replication Time Control (RTC)
        </Checkbox>
        <Checkbox
          checked={draft.metrics || draft.replicationTimeControl}
          disabled={draft.replicationTimeControl}
          description={
            'With replication metrics, you can monitor the total number and size of operations ' +
            'that are pending replication. The emulator keeps the setting but publishes no ' +
            'replication metrics.'
          }
          onChange={({ detail }) => onChange({ metrics: detail.checked })}
        >
          Replication metrics
        </Checkbox>
        <Checkbox
          checked={draft.deleteMarkers && canReplicateMarkers}
          disabled={!canReplicateMarkers}
          description={
            'Delete markers created by S3 delete operations will be replicated. Delete markers ' +
            'created by lifecycle rules are not replicated. Not available with a tag filter.'
          }
          onChange={({ detail }) => onChange({ deleteMarkers: detail.checked })}
        >
          Delete marker replication
        </Checkbox>
        <Checkbox
          checked={draft.replicaModifications}
          description={
            'Replicate metadata changes made to replicas in this bucket to the destination bucket.'
          }
          onChange={({ detail }) => onChange({ replicaModifications: detail.checked })}
        >
          Replica modification sync
        </Checkbox>
      </SpaceBetween>
    </Container>
  );
}
