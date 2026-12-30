import Button from '@cloudscape-design/components/button';
import SpaceBetween from '@cloudscape-design/components/space-between';
import type { TableProps } from '@cloudscape-design/components/table';
import { useState } from 'react';

import { InfoLink } from '../../../components/InfoLink';
import { ResourceTable } from '../../../components/ResourceTable';
import { RouterLink, useFollowLink } from '../../../components/RouterLink';
import { EMPTY_VALUE } from '../../../config';
import { formatStreamDate } from '../../kinesis/kinesis-format';
import { s3Paths } from '../../s3/s3-paths';
import { DeleteStreamModal } from '../DeleteStreamModal';
import { destinationLabel, enabledLabel, formatStatus, sourceLabel } from '../firehose-format';
import { firehosePaths } from '../firehose-paths';
import { isDeletable, useFirehoseStreams } from '../firehose-queries';
import type { Destination, FirehoseStream } from '../firehose-types';
import { StreamStatus } from '../StreamStatus';

const TITLE = 'Firehose streams';

function destinationUrl(destination: Destination): string {
  if (destination.type === 'S3') return destination.bucket;
  return destination.type === 'HttpEndpoint' ? destination.url : '';
}

const hasLambda = ({ transformation }: FirehoseStream) => transformation.lambda !== null;

function byText(textOf: (stream: FirehoseStream) => string) {
  return (first: FirehoseStream, second: FirehoseStream) =>
    textOf(first).localeCompare(textOf(second));
}

const COLUMNS: TableProps.ColumnDefinition<FirehoseStream>[] = [
  {
    id: 'name',
    header: 'Name',
    cell: (stream) => (
      <RouterLink href={firehosePaths.stream(stream.name)}>{stream.name}</RouterLink>
    ),
    sortingField: 'name',
    isRowHeader: true,
    width: 230,
  },
  {
    id: 'status',
    header: 'Status',
    cell: (stream) => <StreamStatus status={stream.status} />,
    sortingField: 'status',
    width: 120,
  },
  {
    id: 'createdAt',
    header: 'Creation time',
    cell: (stream) => formatStreamDate(stream.createdAt),
    sortingField: 'createdAt',
    width: 190,
  },
  {
    id: 'source',
    header: 'Source',
    cell: sourceLabel,
    sortingComparator: byText(sourceLabel),
    width: 160,
  },
  {
    id: 'transformation',
    header: 'Data transformation',
    cell: (stream) => enabledLabel(hasLambda(stream)),
    sortingComparator: (first, second) => Number(hasLambda(first)) - Number(hasLambda(second)),
    width: 175,
  },
  {
    id: 'destinationType',
    header: 'Destination type',
    cell: destinationLabel,
    sortingComparator: byText(destinationLabel),
    width: 150,
  },
  {
    id: 'destinationUrl',
    header: 'Destination URL',
    cell: ({ destination }) =>
      destination.type === 'S3' ? (
        <RouterLink href={s3Paths.bucket(destination.bucket)}>{destination.bucket}</RouterLink>
      ) : (
        destinationUrl(destination) || EMPTY_VALUE
      ),
    sortingComparator: byText(({ destination }) => destinationUrl(destination)),
    width: 220,
  },
];

export function FirehoseStreamsPage() {
  const followLink = useFollowLink();
  const query = useFirehoseStreams();
  const [nameToDelete, setNameToDelete] = useState<string>();

  return (
    <>
      <ResourceTable
        title={TITLE}
        resourceLabel={TITLE}
        info={<InfoLink topic="Firehose streams" />}
        description="You can create a Firehose stream to set up a source, destination, and optional transformation for your streaming data delivery."
        query={query}
        columnDefinitions={COLUMNS}
        getKey={(stream) => stream.name}
        getName={(stream) => stream.name}
        getSearchTexts={(stream) => [
          stream.name,
          formatStatus(stream.status),
          sourceLabel(stream),
          destinationLabel(stream),
          destinationUrl(stream.destination),
        ]}
        isSelectable
        emptyTitle="No Firehose streams"
        emptyDescription="There are no Firehose streams to display."
        emptyAction={
          <Button href={firehosePaths.createStream} onFollow={followLink}>
            Create Firehose stream
          </Button>
        }
        renderActions={(selected) => (
          <SpaceBetween direction="horizontal" size="xs">
            <Button
              disabled={!selected || !isDeletable(selected)}
              onClick={() => setNameToDelete(selected?.name)}
            >
              Delete
            </Button>
            <Button variant="primary" href={firehosePaths.createStream} onFollow={followLink}>
              Create Firehose stream
            </Button>
          </SpaceBetween>
        )}
      />
      {nameToDelete && (
        <DeleteStreamModal name={nameToDelete} onDismiss={() => setNameToDelete(undefined)} />
      )}
    </>
  );
}
