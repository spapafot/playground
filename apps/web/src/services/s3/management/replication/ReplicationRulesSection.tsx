import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import SpaceBetween from '@cloudscape-design/components/space-between';
import type { TableProps } from '@cloudscape-design/components/table';

import { CopyableValue } from '../../../../components/CopyableValue';
import { RouterLink } from '../../../../components/RouterLink';
import { DEFAULT_REGION } from '../../../../config';
import { BucketConfigurationTable } from '../../components/BucketConfigurationTable';
import { EnabledStatus } from '../../components/EnabledStatus';
import { ObjectFilterSummary } from '../../filters/ObjectFilterSummary';
import { buildS3Uri, formatStorageClass } from '../../s3-format';
import { s3Paths } from '../../s3-paths';
import type { Section } from '../../s3-types';
import { managementApi } from '../management-api';
import type { ReplicationConfiguration, ReplicationRule } from '../management-types';
import { RuleStatusMenu } from '../RuleStatusMenu';

const DESCRIPTION =
  'Use replication rules to define options you want Amazon S3 to apply during replication such ' +
  'as server-side encryption, replica ownership, transitioning replicas to another storage ' +
  'class, and more.';

const COLUMN_DEFINITIONS: TableProps.ColumnDefinition<ReplicationRule>[] = [
  { id: 'name', header: 'Replication rule name', cell: (rule) => rule.name, isRowHeader: true },
  { id: 'status', header: 'Status', cell: (rule) => <EnabledStatus enabled={rule.enabled} /> },
  {
    id: 'destination',
    header: 'Destination bucket',
    cell: ({ destinationBucket }) => (
      <RouterLink href={s3Paths.bucket(destinationBucket)}>
        {buildS3Uri(destinationBucket).slice(0, -1)}
      </RouterLink>
    ),
  },
  { id: 'region', header: 'Destination Region', cell: () => DEFAULT_REGION },
  { id: 'priority', header: 'Priority', cell: (rule) => rule.priority },
  { id: 'scope', header: 'Scope', cell: (rule) => <ObjectFilterSummary filter={rule.filter} /> },
  {
    id: 'storageClass',
    header: 'Storage class',
    cell: ({ storageClass }) =>
      storageClass === null ? 'Same as source' : formatStorageClass(storageClass),
  },
  {
    id: 'timeControl',
    header: 'Replication Time Control',
    cell: (rule) => <EnabledStatus enabled={rule.replicationTimeControl} />,
  },
  {
    id: 'kms',
    header: 'KMS-encrypted objects (SSE-KMS or DSSE-KMS)',
    cell: (rule) => (rule.replicaKmsKeyId === null ? 'Do not replicate' : 'Replicate'),
  },
  {
    id: 'deleteMarkers',
    header: 'Delete marker replication',
    cell: (rule) => <EnabledStatus enabled={rule.deleteMarkers} />,
  },
  {
    id: 'replicaModifications',
    header: 'Replica modification sync',
    cell: (rule) => <EnabledStatus enabled={rule.replicaModifications} />,
  },
];

interface ReplicationRulesSectionProps {
  bucketName: string;
  section: Section<ReplicationConfiguration>;
}

export function ReplicationRulesSection({ bucketName, section }: ReplicationRulesSectionProps) {
  const roleArn = section.status === 'ok' ? section.value.roleArn : '';
  return (
    <BucketConfigurationTable
      bucketName={bucketName}
      title="Replication rules"
      description={
        <SpaceBetween size="s">
          <div>{DESCRIPTION}</div>
          {roleArn && (
            <KeyValuePairs
              items={[
                {
                  label: 'IAM role',
                  value: <CopyableValue label="IAM role ARN" value={roleArn} />,
                },
              ]}
            />
          )}
        </SpaceBetween>
      }
      section={section.status === 'ok' ? { status: 'ok', value: section.value.rules } : section}
      itemLabel="replication rule"
      getName={(rule) => rule.name}
      columnDefinitions={COLUMN_DEFINITIONS}
      createLabel="Create replication rule"
      createPath={s3Paths.createConfiguration(bucketName, 'replication')}
      editPath={(name) => s3Paths.editConfiguration(bucketName, 'replication', name)}
      deleteItems={(names) => managementApi.deleteRules(bucketName, 'replication-rules', names)}
      selectionActions={(selectedRules) => (
        <RuleStatusMenu
          bucketName={bucketName}
          kind="replication-rules"
          selectedRules={selectedRules}
        />
      )}
      empty={{
        title: 'No replication rules',
        description: "You don't have any rules in the replication configuration.",
      }}
    />
  );
}
