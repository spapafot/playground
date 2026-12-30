import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';

import { InfoLink } from '../../../components/InfoLink';
import { ShardCountField } from '../fields/CapacityFields';
import { findShardCountError, shardRangeOfStream } from '../fields/stream-rules';
import { useStreamLimits } from '../kinesis-queries';
import type { DataStreamDetails, StreamLimits } from '../kinesis-types';
import { EditStreamPage } from './EditStreamPage';
import { NotForCapacityMode } from './NotForCapacityMode';
import { type SettingDefinition, SettingForm } from './SettingForm';

function shardsDefinition(
  limits: StreamLimits | undefined,
): SettingDefinition<'shard-count', { count: string }> {
  return {
    setting: 'shard-count',
    label: 'number of shards',
    title: (name) => `Edit provisioned shards for ${name}`,
    read: (stream) => stream.openShardCount,
    toValues: (count) => ({ count: String(count) }),
    toSetting: ({ count }) => Number(count),
    findError: ({ count }, stream) =>
      findShardCountError(count, shardRangeOfStream(stream, limits)),
    describe: ({ count }) => ({ 'Provisioned shards': count }),
  };
}

function ShardsForm({ openedWith }: { openedWith: DataStreamDetails }) {
  const { data: limits } = useStreamLimits();
  return (
    <SettingForm openedWith={openedWith} definition={shardsDefinition(limits)}>
      {({ stream, values, change, errorText }) => (
        <Container
          header={
            <Header variant="h2" info={<InfoLink topic="Provisioned shards" />}>
              Provisioned shards
            </Header>
          }
        >
          <ShardCountField
            value={values.count}
            range={shardRangeOfStream(stream, limits)}
            description="Each provisioned shard ingests up to 1 MiB/second and 1000 records/second and emits up to 2 MiB/second."
            totalsDescription="Total data stream capacity is calculated based on the provisioned shards entered above."
            errorText={errorText}
            onChange={(count) => change({ count })}
          />
        </Container>
      )}
    </SettingForm>
  );
}

export function EditProvisionedShardsPage() {
  return (
    <EditStreamPage>
      {(stream) =>
        stream.capacityMode === 'PROVISIONED' ? (
          <ShardsForm openedWith={stream} />
        ) : (
          <NotForCapacityMode streamName={stream.name}>
            Only a data stream in provisioned mode has a number of shards that you can set.
          </NotForCapacityMode>
        )
      }
    </EditStreamPage>
  );
}
