import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table from '@cloudscape-design/components/table';
import type { UseMutationResult } from '@tanstack/react-query';
import { useState } from 'react';

import type { ApiError } from '../../../api/client';
import { CopyableValue } from '../../../components/CopyableValue';
import { DeleteResourceModal } from '../shared/DeleteResourceModal';
import { tableBucketName } from './replication-form';
import { ReplicationModal } from './ReplicationModal';
import type { ReplicationChange, ReplicationConfiguration } from './table-buckets-types';

type Mutation<Input> = Pick<
  UseMutationResult<void, ApiError, Input>,
  'mutate' | 'isPending' | 'error'
>;

interface ReplicationSectionProps {
  /** For example "Table bucket replication configuration". */
  title: string;
  description: string;
  emptyText: string;
  configuration: ReplicationConfiguration | null;
  sourceBucketArn: string;
  putMutation: Mutation<ReplicationChange>;
  deleteMutation: Mutation<void>;
}

type OpenModal = 'edit' | 'delete' | null;

/** The replication configuration of a table bucket or of one table, with its editor. */
export function ReplicationSection({
  title,
  description,
  emptyText,
  configuration,
  sourceBucketArn,
  putMutation,
  deleteMutation,
}: ReplicationSectionProps) {
  const [openModal, setOpenModal] = useState<OpenModal>(null);
  // Titles start upper case; in sentences they follow a verb
  const lowerTitle = `${title.charAt(0).toLowerCase()}${title.slice(1)}`;
  const createLabel = `Create ${lowerTitle}`;

  return (
    <Container
      header={
        <Header
          variant="h2"
          description={description}
          actions={
            configuration ? (
              <SpaceBetween direction="horizontal" size="xs">
                <Button onClick={() => setOpenModal('delete')}>Delete</Button>
                <Button onClick={() => setOpenModal('edit')}>Edit</Button>
              </SpaceBetween>
            ) : (
              <Button onClick={() => setOpenModal('edit')}>{createLabel}</Button>
            )
          }
        >
          {title}
        </Header>
      }
    >
      {configuration ? (
        <SpaceBetween size="l">
          <KeyValuePairs
            items={[
              {
                label: 'IAM role',
                value: <CopyableValue label="IAM role ARN" value={configuration.roleArn} />,
              },
            ]}
          />
          <Table
            variant="embedded"
            items={configuration.destinations}
            trackBy="bucketArn"
            columnDefinitions={[
              {
                id: 'bucket',
                header: 'Destination table bucket',
                cell: ({ bucketArn }) => tableBucketName(bucketArn),
                isRowHeader: true,
              },
              {
                id: 'arn',
                header: 'Table bucket ARN',
                cell: ({ bucketArn }) => bucketArn,
              },
              {
                id: 'metrics',
                header: 'Replication metrics',
                cell: ({ publishMetrics }) => (publishMetrics ? 'Enabled' : 'Disabled'),
              },
            ]}
          />
        </SpaceBetween>
      ) : (
        <Box color="text-body-secondary">{emptyText}</Box>
      )}
      {openModal === 'edit' && (
        <ReplicationModal
          title={configuration ? `Edit ${lowerTitle}` : createLabel}
          current={configuration}
          sourceBucketArn={sourceBucketArn}
          mutation={putMutation}
          successMessage={`Successfully saved the ${lowerTitle}`}
          onDismiss={() => setOpenModal(null)}
        />
      )}
      {openModal === 'delete' && (
        <DeleteResourceModal
          resourceType="replication configuration"
          resourceName="confirm"
          successMessage={`Successfully deleted the ${lowerTitle}`}
          mutation={deleteMutation}
          input={undefined}
          onDismiss={() => setOpenModal(null)}
        >
          S3 Tables stops replicating new changes. Replicas that exist stay in their table buckets.
        </DeleteResourceModal>
      )}
    </Container>
  );
}
