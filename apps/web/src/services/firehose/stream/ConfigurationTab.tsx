import Alert from '@cloudscape-design/components/alert';
import Button from '@cloudscape-design/components/button';
import ColumnLayout from '@cloudscape-design/components/column-layout';
import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import SpaceBetween from '@cloudscape-design/components/space-between';
import type { ReactNode } from 'react';

import { InfoLink } from '../../../components/InfoLink';
import { useFollowLink } from '../../../components/RouterLink';
import { TagsTable } from '../../../components/TagsTable';
import { ResourceLink } from '../../eventbridge/components/ResourceLink';
import { SERVICE_ACCESS_DESCRIPTION } from '../create/AdvancedSettings';
import { ERROR_LOGGING_NOTE } from '../fields/ErrorLoggingField';
import { enabledLabel, encryptionLabel, formatSeconds } from '../firehose-format';
import { type EditPageId, firehosePaths } from '../firehose-paths';
import { isActive, isEncryptionMoving } from '../firehose-queries';
import type { FirehoseStreamDetails } from '../firehose-types';
import { BackupSettings, DestinationSettings } from './DestinationSettings';

interface EditButtonProps {
  stream: FirehoseStreamDetails;
  page: EditPageId;
  children?: ReactNode;
}

/** Off until the stream is active, because Firehose refuses changes until then. */
function EditButton({ stream, page, children = 'Edit' }: EditButtonProps) {
  const followLink = useFollowLink();
  const isOff = !isActive(stream);
  return (
    <Button
      href={firehosePaths.edit(stream.name, page)}
      disabled={isOff}
      disabledReason={isOff ? 'Wait until the Firehose stream is active.' : undefined}
      onFollow={followLink}
    >
      {children}
    </Button>
  );
}

interface SettingContainerProps {
  title: string;
  info?: ReactNode;
  description: string;
  actions?: ReactNode;
  children: ReactNode;
}

function SettingContainer({ title, info, description, actions, children }: SettingContainerProps) {
  return (
    <Container
      header={
        <Header variant="h2" info={info} description={description} actions={actions}>
          {title}
        </Header>
      }
    >
      {children}
    </Container>
  );
}

const onOff = (isOn: boolean) => (isOn ? 'On' : 'Off');

function TransformationSettings({ stream }: { stream: FirehoseStreamDetails }) {
  const { lambda, decompressesLogs, extractsMessages } = stream.transformation;
  // Not offered for an HTTP endpoint, but the stream can have it from somewhere else
  const hasDecompression = stream.destination.type === 'S3' || decompressesLogs;
  return (
    <SettingContainer
      title="Transform and convert records"
      description="Configure Amazon Data Firehose to transform and convert your record data."
      actions={<EditButton stream={stream} page="edit-transformation" />}
    >
      <ColumnLayout columns={1} borders="horizontal">
        <KeyValuePairs
          columns={2}
          items={[
            {
              label: 'Transform source records with AWS Lambda',
              info: <InfoLink topic="Transform source records with AWS Lambda" />,
              value: onOff(lambda !== null),
            },
            ...(lambda
              ? [
                  {
                    label: 'AWS Lambda function',
                    value: <ResourceLink arn={lambda.functionArn} />,
                  },
                  {
                    label: 'Buffer size',
                    value: lambda.bufferSizeMb === null ? '-' : `${lambda.bufferSizeMb} MB`,
                  },
                  {
                    label: 'Buffer interval',
                    value:
                      lambda.bufferIntervalSeconds === null
                        ? '-'
                        : formatSeconds(lambda.bufferIntervalSeconds),
                  },
                ]
              : []),
          ]}
        />
        {hasDecompression && (
          <KeyValuePairs
            columns={2}
            items={[
              {
                label: 'Decompress source records from Amazon CloudWatch Logs',
                info: <InfoLink topic="Decompress source records from Amazon CloudWatch Logs" />,
                value: onOff(decompressesLogs),
              },
              {
                label: 'Extract message fields only from log events',
                value: onOff(extractsMessages),
              },
            ]}
          />
        )}
      </ColumnLayout>
    </SettingContainer>
  );
}

function EncryptionSettings({ stream }: { stream: FirehoseStreamDetails }) {
  const { encryption, kinesisSource } = stream;
  const isEncrypted = encryption.status === 'ENABLED';
  return (
    <SettingContainer
      title="Server-side encryption (SSE)"
      info={<InfoLink topic="Server-side encryption" />}
      description="You can use AWS Key Management Service (KMS) to create and manage keys and to control the use of encryption across a wide range of AWS services in your applications."
      actions={
        // Firehose has no encryption of its own for a stream that reads from Kinesis
        kinesisSource || isEncryptionMoving(stream) ? undefined : (
          <EditButton stream={stream} page="edit-encryption" />
        )
      }
    >
      <SpaceBetween size="m">
        {kinesisSource && (
          <Alert type="info">
            Amazon Data Firehose does not support SSE for Firehose stream with Kinesis data stream
            source as no data is stored at rest. Turn on the encryption of the Kinesis data stream
            instead.
          </Alert>
        )}
        {encryption.failure && <Alert type="error">{encryption.failure}</Alert>}
        <KeyValuePairs
          columns={2}
          items={[
            { label: 'Server-side encryption', value: encryptionLabel(encryption.status) },
            ...(isEncrypted
              ? [
                  {
                    label: 'AWS KMS key',
                    value: encryption.keyArn ? (
                      <ResourceLink arn={encryption.keyArn} />
                    ) : (
                      'AWS owned key'
                    ),
                  },
                ]
              : []),
          ]}
        />
      </SpaceBetween>
    </SettingContainer>
  );
}

function ErrorLogSettings({ stream }: { stream: FirehoseStreamDetails }) {
  const isEnabled = stream.errorLogging?.isEnabled ?? false;
  return (
    <SettingContainer
      title="Destination error logs"
      info={<InfoLink topic="Amazon CloudWatch error logging" />}
      description="Choose Enabled if you want Amazon Data Firehose to log record delivery errors to CloudWatch Logs."
      actions={<EditButton stream={stream} page="edit-error-logging" />}
    >
      <SpaceBetween size="m">
        <KeyValuePairs
          columns={3}
          items={[
            { label: 'Amazon CloudWatch error logging', value: enabledLabel(isEnabled) },
            ...(isEnabled
              ? [
                  { label: 'Log group', value: stream.errorLogging?.logGroupName || '-' },
                  { label: 'Log stream', value: stream.errorLogging?.logStreamName || '-' },
                ]
              : []),
          ]}
        />
        {isEnabled && <Alert type="info">{ERROR_LOGGING_NOTE}</Alert>}
      </SpaceBetween>
    </SettingContainer>
  );
}

function ServiceAccessSettings({ stream }: { stream: FirehoseStreamDetails }) {
  const { roleArn, kinesisSource } = stream;
  const hasOtherSourceRole = kinesisSource !== null && kinesisSource.roleArn !== roleArn;
  return (
    <SettingContainer
      title="Service access"
      info={<InfoLink topic="Service access" />}
      description={SERVICE_ACCESS_DESCRIPTION}
      actions={<EditButton stream={stream} page="edit-service-access" />}
    >
      <KeyValuePairs
        columns={2}
        items={[
          { label: 'IAM role', value: <ResourceLink arn={roleArn} /> },
          ...(hasOtherSourceRole
            ? [
                {
                  label: 'IAM role for the Kinesis data stream',
                  value: <ResourceLink arn={kinesisSource.roleArn} />,
                },
              ]
            : []),
        ]}
      />
    </SettingContainer>
  );
}

export function ConfigurationTab({ stream }: { stream: FirehoseStreamDetails }) {
  const { destination, backup } = stream;
  return (
    <SpaceBetween size="l">
      {destination.type === 'Other' ? (
        <Alert type="info">
          Playground has no settings for a stream that delivers to {destination.label}. Use the AWS
          CLI or an SDK to see and change them.
        </Alert>
      ) : (
        <SpaceBetween size="l">
          <TransformationSettings stream={stream} />
          <SettingContainer
            title="Destination settings"
            info={<InfoLink topic="Destination settings" />}
            description="Specify the destination settings for your Firehose stream."
            actions={<EditButton stream={stream} page="edit-destination" />}
          >
            <DestinationSettings destination={destination} />
          </SettingContainer>
          <SettingContainer
            title="Backup settings"
            info={<InfoLink topic="Backup settings" />}
            description="Enabling source record backup ensures that source records can be recovered if record processing transformation does not produce the desired results."
            actions={<EditButton stream={stream} page="edit-backup" />}
          >
            <BackupSettings backup={backup} />
          </SettingContainer>
        </SpaceBetween>
      )}
      <EncryptionSettings stream={stream} />
      {destination.type !== 'Other' && <ErrorLogSettings stream={stream} />}
      {destination.type !== 'Other' && <ServiceAccessSettings stream={stream} />}
      <TagsTable
        tags={stream.tags}
        emptyDescription="No tags associated with this resource."
        actions={
          <EditButton stream={stream} page="manage-tags">
            Manage tags
          </EditButton>
        }
      />
    </SpaceBetween>
  );
}
