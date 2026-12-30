import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs, {
  type KeyValuePairsProps,
} from '@cloudscape-design/components/key-value-pairs';

import { CopyableValue } from '../../../components/CopyableValue';
import { ResourceLink } from '../../eventbridge/components/ResourceLink';
import { formatStreamDate } from '../../kinesis/kinesis-format';
import { destinationLabel, enabledLabel, sourceLabel } from '../firehose-format';
import type { FirehoseStreamDetails } from '../firehose-types';
import { StreamStatus } from '../StreamStatus';

export function StreamDetails({ stream }: { stream: FirehoseStreamDetails }) {
  const { destination, kinesisSource, transformation } = stream;
  const columns: KeyValuePairsProps.Pair[][] = [
    [
      { label: 'Status', value: <StreamStatus status={stream.status} /> },
      {
        label: 'Source',
        value: (
          <>
            <div>{sourceLabel(stream)}</div>
            {kinesisSource && <ResourceLink arn={kinesisSource.streamArn} />}
          </>
        ),
      },
    ],
    [
      { label: 'Destination', value: destinationLabel(stream) },
      { label: 'ARN', value: <CopyableValue label="ARN" value={stream.arn} /> },
    ],
    [
      { label: 'Data transformation', value: enabledLabel(transformation.lambda !== null) },
      {
        label: 'Dynamic partitioning',
        value: enabledLabel(destination.type === 'S3' && destination.isPartitioned),
      },
    ],
    [{ label: 'Creation time', value: formatStreamDate(stream.createdAt) }],
  ];
  return (
    <Container header={<Header variant="h2">Firehose stream details</Header>}>
      <KeyValuePairs
        columns={columns.length}
        items={columns.map((items) => ({ type: 'group', items }))}
      />
    </Container>
  );
}
