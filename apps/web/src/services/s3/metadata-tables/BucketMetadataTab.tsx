import Alert from '@cloudscape-design/components/alert';
import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import SpaceBetween from '@cloudscape-design/components/space-between';
import StatusIndicator, {
  type StatusIndicatorProps,
} from '@cloudscape-design/components/status-indicator';
import type { ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';

import type { Bucket } from '../../../api/types';
import { CopyableValue } from '../../../components/CopyableValue';
import { EmptyState } from '../../../components/EmptyState';
import { EMPTY_VALUE } from '../../../config';
import { EditSettingButton } from '../components/EditSettingButton';
import { QueryGate } from '../components/QueryGate';
import { SettingContainer } from '../components/SettingContainer';
import { s3Paths } from '../s3-paths';
import { DeleteMetadataButton } from './DeleteMetadataButton';
import {
  INVENTORY_DESCRIPTION,
  JOURNAL_DESCRIPTION,
  METADATA_DESCRIPTION,
} from './metadata-descriptions';
import {
  type MetadataConfiguration,
  type MetadataTable,
  useMetadataConfiguration,
} from './metadata-tables-api';

const PAIR_COLUMNS = 3;

const TABLE_STATUSES: Record<string, { type: StatusIndicatorProps.Type; label: string }> = {
  CREATING: { type: 'in-progress', label: 'Creating' },
  BACKFILLING: { type: 'in-progress', label: 'Backfilling' },
  ACTIVE: { type: 'success', label: 'Active' },
  FAILED: { type: 'error', label: 'Failed' },
};

function TableStatus({ status }: { status: string }) {
  const known = TABLE_STATUSES[status];
  if (!known) return <>{status || EMPTY_VALUE}</>;
  return <StatusIndicator type={known.type}>{known.label}</StatusIndicator>;
}

interface TableDetailsProps {
  table: MetadataTable;
  tableLabel: string;
  extraItems?: { label: string; value: ReactNode }[];
}

function TableDetails({ table, tableLabel, extraItems = [] }: TableDetailsProps) {
  return (
    <SpaceBetween size="m">
      {table.errorMessage && (
        <Alert type="error" header="S3 couldn't create this table">
          {table.errorMessage}
        </Alert>
      )}
      <KeyValuePairs
        columns={PAIR_COLUMNS}
        items={[
          { label: 'Table name', value: table.name || EMPTY_VALUE },
          { label: 'Table status', value: <TableStatus status={table.status} /> },
          ...extraItems,
          {
            label: 'Table ARN',
            value: table.arn ? (
              <CopyableValue label={`ARN of the ${tableLabel}`} value={table.arn} />
            ) : (
              EMPTY_VALUE
            ),
          },
        ]}
      />
    </SpaceBetween>
  );
}

interface MetadataTablesProps {
  bucketName: string;
  configuration: MetadataConfiguration;
}

function MetadataTables({ bucketName, configuration }: MetadataTablesProps) {
  const { journalTable, inventoryTable } = configuration;
  const { recordExpirationDays } = journalTable;
  return (
    <SpaceBetween size="l">
      <Container
        header={
          <Header
            variant="h2"
            description={JOURNAL_DESCRIPTION}
            actions={
              <EditSettingButton
                bucketName={bucketName}
                settingId="journaltable"
                settingName="journal table"
              />
            }
          >
            Journal table
          </Header>
        }
      >
        <TableDetails
          table={journalTable}
          tableLabel="journal table"
          extraItems={[
            {
              label: 'Record expiration',
              value: recordExpirationDays === null ? 'Disabled' : `${recordExpirationDays} days`,
            },
          ]}
        />
      </Container>
      <Container
        header={
          <Header
            variant="h2"
            description={INVENTORY_DESCRIPTION}
            actions={
              <EditSettingButton
                bucketName={bucketName}
                settingId="inventorytable"
                settingName="live inventory table"
              />
            }
          >
            Live inventory table
          </Header>
        }
      >
        {inventoryTable ? (
          <TableDetails table={inventoryTable} tableLabel="live inventory table" />
        ) : (
          <KeyValuePairs items={[{ label: 'Configuration status', value: 'Disabled' }]} />
        )}
      </Container>
    </SpaceBetween>
  );
}

function CreateButton({ bucketName }: { bucketName: string }) {
  const navigate = useNavigate();
  return (
    <Button onClick={() => navigate(s3Paths.editSetting(bucketName, 'metadatatables'))}>
      Create metadata configuration
    </Button>
  );
}

export function BucketMetadataTab({ bucket }: { bucket: Bucket }) {
  const { name: bucketName } = bucket;
  return (
    <QueryGate query={useMetadataConfiguration(bucketName)} resourceLabel="metadata configuration">
      {(section) => {
        const configuration = section.status === 'ok' ? section.value : null;
        return (
          <SpaceBetween size="l">
            <SettingContainer
              title="Metadata configuration"
              description={METADATA_DESCRIPTION}
              section={section}
              actions={
                configuration ? (
                  <DeleteMetadataButton bucketName={bucketName} />
                ) : (
                  section.status === 'ok' && <CreateButton bucketName={bucketName} />
                )
              }
            >
              {(value) =>
                value ? (
                  <KeyValuePairs
                    columns={PAIR_COLUMNS}
                    items={[
                      { label: 'Table bucket type', value: 'AWS managed' },
                      { label: 'Namespace', value: value.namespace },
                      {
                        label: 'Table bucket ARN',
                        value: (
                          <CopyableValue label="Table bucket ARN" value={value.tableBucketArn} />
                        ),
                      },
                    ]}
                  />
                ) : (
                  <EmptyState
                    title="No metadata configuration"
                    description="Create a metadata configuration to store object metadata in tables."
                    action={<CreateButton bucketName={bucketName} />}
                  />
                )
              }
            </SettingContainer>
            {configuration && (
              <MetadataTables bucketName={bucketName} configuration={configuration} />
            )}
          </SpaceBetween>
        );
      }}
    </QueryGate>
  );
}
