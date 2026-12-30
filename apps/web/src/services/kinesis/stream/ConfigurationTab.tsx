import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import SpaceBetween from '@cloudscape-design/components/space-between';
import type { ReactNode } from 'react';

import { InfoLink } from '../../../components/InfoLink';
import { useFollowLink } from '../../../components/RouterLink';
import { TagsTable } from '../../../components/TagsTable';
import { EMPTY_VALUE } from '../../../config';
import { SHARD_READ_MIB, SHARD_WRITE_MIB, SHARD_WRITE_RECORDS } from '../fields/shard-estimate';
import {
  CAPACITY_MODE_LABELS,
  formatRecordSize,
  formatRetentionInFull,
  RECORD_DISTRIBUTION_LABELS,
} from '../kinesis-format';
import { type EditPageId, kinesisPaths } from '../kinesis-paths';
import { isActive } from '../kinesis-queries';
import type { DataStreamDetails } from '../kinesis-types';

interface EditButtonProps {
  stream: DataStreamDetails;
  page: EditPageId;
  children: ReactNode;
}

/** Off while the stream is busy with a change, because Kinesis refuses another one until then. */
function EditButton({ stream, page, children }: EditButtonProps) {
  const followLink = useFollowLink();
  const isOff = !isActive(stream);
  return (
    <Button
      href={kinesisPaths.edit(stream.name, page)}
      disabled={isOff}
      disabledReason={isOff ? 'Wait until the data stream is active.' : undefined}
      onFollow={followLink}
    >
      {children}
    </Button>
  );
}

interface SettingContainerProps {
  title: string;
  topic?: string;
  actions: ReactNode;
  children: ReactNode;
}

function SettingContainer({ title, topic = title, actions, children }: SettingContainerProps) {
  return (
    <Container
      header={
        <Header variant="h2" info={<InfoLink topic={topic} />} actions={actions}>
          {title}
        </Header>
      }
    >
      {children}
    </Container>
  );
}

function CapacitySettings({ stream }: { stream: DataStreamDetails }) {
  const isProvisioned = stream.capacityMode === 'PROVISIONED';
  const shards = stream.openShardCount;
  const count = (value: number) => value.toLocaleString('en-US');
  return (
    <SettingContainer
      title="Data stream capacity"
      actions={
        <SpaceBetween direction="horizontal" size="xs">
          <EditButton stream={stream} page="edit-capacity-mode">
            Edit capacity mode
          </EditButton>
          {isProvisioned && (
            <EditButton stream={stream} page="edit-provisioned-shards">
              Edit provisioned shards
            </EditButton>
          )}
        </SpaceBetween>
      }
    >
      <KeyValuePairs
        columns={4}
        items={[
          { label: 'Capacity mode', value: CAPACITY_MODE_LABELS[stream.capacityMode] },
          { label: isProvisioned ? 'Provisioned shards' : 'Open shards', value: count(shards) },
          {
            type: 'group',
            title: 'Write capacity',
            items: [
              {
                label: 'Maximum',
                value: (
                  <>
                    <div>{count(shards * SHARD_WRITE_MIB)} MiB/second</div>
                    <div>{count(shards * SHARD_WRITE_RECORDS)} records/second</div>
                  </>
                ),
              },
            ],
          },
          {
            type: 'group',
            title: 'Read capacity',
            items: [{ label: 'Maximum', value: `${count(shards * SHARD_READ_MIB)} MiB/second` }],
          },
        ]}
      />
    </SettingContainer>
  );
}

function LabelledSetting({
  label,
  description,
  children,
}: {
  label: string;
  description: string;
  children: ReactNode;
}) {
  return (
    <div>
      <Box variant="awsui-key-label">{label}</Box>
      <Box variant="small" color="text-body-secondary" display="block">
        {description}
      </Box>
      <div>{children}</div>
    </div>
  );
}

export function ConfigurationTab({ stream }: { stream: DataStreamDetails }) {
  const { encryptionKeyId, shardLevelMetrics } = stream;
  return (
    <SpaceBetween size="l">
      <CapacitySettings stream={stream} />
      {stream.capacityMode === 'ON_DEMAND' && (
        <SettingContainer
          title="Record distribution strategy"
          actions={
            <EditButton stream={stream} page="edit-record-distribution-strategy">
              Edit
            </EditButton>
          }
        >
          <KeyValuePairs
            items={[
              {
                label: 'Strategy',
                value: stream.recordDistribution
                  ? RECORD_DISTRIBUTION_LABELS[stream.recordDistribution]
                  : EMPTY_VALUE,
              },
            ]}
          />
        </SettingContainer>
      )}
      <SettingContainer
        title="Maximum record size"
        actions={
          <EditButton stream={stream} page="edit-maximum-record-size">
            Edit
          </EditButton>
        }
      >
        <KeyValuePairs
          items={[
            { label: 'Maximum record size', value: formatRecordSize(stream.maxRecordSizeKib) },
          ]}
        />
      </SettingContainer>
      <TagsTable
        tags={stream.tags}
        emptyDescription="No tags associated with this resource."
        actions={
          <EditButton stream={stream} page="manage-tags">
            Manage tags
          </EditButton>
        }
      />
      <SettingContainer
        title="Encryption"
        actions={
          <EditButton stream={stream} page="edit-encryption">
            Edit
          </EditButton>
        }
      >
        <SpaceBetween size="m">
          <LabelledSetting
            label="Server-side encryption"
            description="Kinesis Data Streams uses AWS Key Management Service (KMS) to encrypt your data."
          >
            {encryptionKeyId ? 'Enabled' : 'Disabled'}
          </LabelledSetting>
          {encryptionKeyId && (
            <KeyValuePairs items={[{ label: 'AWS KMS key', value: encryptionKeyId }]} />
          )}
        </SpaceBetween>
      </SettingContainer>
      <SettingContainer
        title="Data retention"
        actions={
          <EditButton stream={stream} page="edit-data-retention-period">
            Edit
          </EditButton>
        }
      >
        <LabelledSetting
          label="Data retention period"
          description="A period of time during which a data stream retains data records. Data retention period can range between 24 hours (default) to 8760 hours."
        >
          {formatRetentionInFull(stream.retentionHours)}
        </LabelledSetting>
      </SettingContainer>
      <SettingContainer
        title="Enhanced (shard-level) metrics"
        actions={
          <EditButton stream={stream} page="edit-enhanced-metrics">
            Edit
          </EditButton>
        }
      >
        <KeyValuePairs
          items={[
            {
              label: 'Enhanced (shard-level) metrics',
              value: shardLevelMetrics.length > 0 ? shardLevelMetrics.join(', ') : 'Disabled',
            },
          ]}
        />
      </SettingContainer>
    </SpaceBetween>
  );
}
