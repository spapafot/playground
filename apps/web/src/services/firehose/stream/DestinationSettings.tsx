import Box from '@cloudscape-design/components/box';
import ColumnLayout from '@cloudscape-design/components/column-layout';
import FormField from '@cloudscape-design/components/form-field';
import KeyValuePairs, {
  type KeyValuePairsProps,
} from '@cloudscape-design/components/key-value-pairs';
import Textarea from '@cloudscape-design/components/textarea';
import type { ReactNode } from 'react';

import { InfoLink } from '../../../components/InfoLink';
import { RouterLink } from '../../../components/RouterLink';
import { EMPTY_VALUE } from '../../../config';
import { ResourceLink } from '../../eventbridge/components/ResourceLink';
import { s3Paths } from '../../s3/s3-paths';
import { showDelimiter } from '../fields/delimiter-text';
import {
  BACKUP_MODE_LABELS,
  COMPRESSION_LABELS,
  enabledLabel,
  formatSeconds,
  NOT_ENABLED,
} from '../firehose-format';
import type { Backup, HttpDestination, S3Delivery, S3Destination } from '../firehose-types';

const COLUMNS = 3;
const PREFIX_ROWS = 2;

interface SectionProps {
  title: string;
  info?: ReactNode;
  items: KeyValuePairsProps.Item[];
}

function Section({ title, info, items }: SectionProps) {
  return (
    <div>
      <Box variant="h3" padding={{ bottom: 's' }}>
        {title} {info}
      </Box>
      <KeyValuePairs columns={COLUMNS} items={items} />
    </div>
  );
}

const bucketLink = (bucket: string) => (
  <RouterLink href={s3Paths.bucket(bucket)}>{bucket}</RouterLink>
);

function bufferItems(settings: Pick<S3Delivery, 'bufferSizeMb' | 'bufferIntervalSeconds'>) {
  return [
    { label: 'Buffer size', value: `${settings.bufferSizeMb} MiB` },
    { label: 'Buffer interval', value: formatSeconds(settings.bufferIntervalSeconds) },
  ];
}

function encryptionItem({ kmsKeyArn }: S3Delivery): KeyValuePairsProps.Pair {
  return {
    label: 'Encryption for data records',
    value: kmsKeyArn ? <ResourceLink arn={kmsKeyArn} /> : 'Encryption setting of the S3 bucket',
  };
}

function partitioningItems(destination: S3Destination): KeyValuePairsProps.Item[] {
  const { deaggregation, partitionQuery } = destination;
  return [
    { label: 'Dynamic partitioning', value: enabledLabel(destination.isPartitioned) },
    { label: 'Multi record deaggregation', value: enabledLabel(deaggregation !== null) },
    {
      label: 'Multi record deaggregation type',
      value: deaggregation ? (deaggregation.type === 'JSON' ? 'JSON' : 'Delimited') : EMPTY_VALUE,
    },
    {
      label: 'Deaggregation delimiter',
      value:
        deaggregation?.type === 'DELIMITED' ? showDelimiter(deaggregation.delimiter) : EMPTY_VALUE,
    },
    { label: 'Inline parsing for JSON', value: partitionQuery ?? NOT_ENABLED },
  ];
}

function S3Settings({ destination }: { destination: S3Destination }) {
  const { partitioningRetrySeconds } = destination;
  return (
    <ColumnLayout columns={1} borders="horizontal">
      <Section
        title="Amazon S3 destination"
        items={[
          { label: 'S3 bucket', value: bucketLink(destination.bucket) },
          { label: 'S3 bucket error output prefix', value: destination.errorPrefix || EMPTY_VALUE },
          {
            label: 'S3 bucket and S3 error output prefix time zone',
            value: destination.timeZone,
          },
          { label: 'New line delimiter', value: enabledLabel(destination.newLineDelimiter) },
        ]}
      />
      <Section
        title="Dynamic partitioning"
        info={<InfoLink topic="Dynamic partitioning" />}
        items={partitioningItems(destination)}
      />
      <FormField label="S3 bucket prefix" stretch>
        <Textarea value={destination.prefix || EMPTY_VALUE} readOnly rows={PREFIX_ROWS} />
      </FormField>
      <KeyValuePairs
        columns={COLUMNS}
        items={[
          { type: 'group', title: 'Buffer hints', items: bufferItems(destination) },
          {
            type: 'group',
            title: 'Compression, file extension, and encryption',
            items: [
              {
                label: 'Compression for data records',
                value: COMPRESSION_LABELS[destination.compression],
              },
              { label: 'File extension format', value: destination.fileExtension || EMPTY_VALUE },
              encryptionItem(destination),
            ],
          },
          {
            type: 'group',
            title: 'Dynamic partitioning retry',
            items: [
              {
                label: 'Retry duration',
                value:
                  partitioningRetrySeconds === null
                    ? EMPTY_VALUE
                    : formatSeconds(partitioningRetrySeconds),
              },
            ],
          },
        ]}
      />
    </ColumnLayout>
  );
}

function HttpSettings({ destination }: { destination: HttpDestination }) {
  const { attributes } = destination;
  return (
    <ColumnLayout columns={1} borders="horizontal">
      <Section
        title="HTTP endpoint destination"
        items={[
          { label: 'HTTP endpoint name', value: destination.endpointName || EMPTY_VALUE },
          { label: 'HTTP endpoint URL', value: destination.url },
          {
            label: 'Content encoding',
            value: destination.contentEncoding === 'GZIP' ? 'GZIP' : NOT_ENABLED,
          },
          { label: 'Retry duration', value: formatSeconds(destination.retrySeconds) },
          ...(destination.secretArn
            ? [{ label: 'Access key', value: <ResourceLink arn={destination.secretArn} /> }]
            : []),
          {
            label: 'Parameters',
            value:
              attributes.length === 0
                ? EMPTY_VALUE
                : attributes.map(({ name, value }, index) => (
                    <div key={index}>
                      {name}: {value || EMPTY_VALUE}
                    </div>
                  )),
          },
        ]}
      />
      <Section title="Buffer hints" items={bufferItems(destination)} />
    </ColumnLayout>
  );
}

export function DestinationSettings({
  destination,
}: {
  destination: S3Destination | HttpDestination;
}) {
  return destination.type === 'S3' ? (
    <S3Settings destination={destination} />
  ) : (
    <HttpSettings destination={destination} />
  );
}

export function BackupSettings({ backup }: { backup: Backup | null }) {
  const settings = backup?.settings;
  return (
    <KeyValuePairs
      columns={COLUMNS}
      items={[
        {
          label: 'Source record backup in Amazon S3',
          value: BACKUP_MODE_LABELS[backup?.mode ?? 'Disabled'],
        },
        ...(settings
          ? [
              { label: 'S3 backup bucket', value: bucketLink(settings.bucket) },
              { label: 'S3 backup bucket prefix', value: settings.prefix || EMPTY_VALUE },
              {
                label: 'S3 backup bucket error output prefix',
                value: settings.errorPrefix || EMPTY_VALUE,
              },
              ...bufferItems(settings),
              {
                label: 'Compression for data records',
                value: COMPRESSION_LABELS[settings.compression],
              },
              encryptionItem(settings),
            ]
          : []),
      ]}
    />
  );
}
