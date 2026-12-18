import Box from '@cloudscape-design/components/box';
import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table from '@cloudscape-design/components/table';

import { isDirectoryBucketName } from '../directory-buckets/directory-bucket-name';
import type { ObjectDetail } from '../s3-types';
import { ObjectEditButton } from './ObjectEditButton';
import type { ObjectSectionProps } from './ObjectSettingsSections';

const USER_METADATA_PREFIX = 'x-amz-meta-';
const CONTENT_TYPE_HEADER = 'Content-Type';

interface TagRow {
  key: string;
  value: string;
}

interface MetadataRow {
  type: 'System defined' | 'User defined';
  key: string;
  value: string;
}

function toMetadataRows(object: ObjectDetail): MetadataRow[] {
  const systemMetadata = { ...object.systemMetadata };
  // Every object has a content type, even when the API lists no system metadata for it.
  if (object.contentType && !(CONTENT_TYPE_HEADER in systemMetadata)) {
    systemMetadata[CONTENT_TYPE_HEADER] = object.contentType;
  }
  const systemRows: MetadataRow[] = Object.entries(systemMetadata).map(([key, value]) => ({
    type: 'System defined',
    key,
    value,
  }));
  const userRows: MetadataRow[] = Object.entries(object.metadata).map(([key, value]) => ({
    type: 'User defined',
    key: `${USER_METADATA_PREFIX}${key}`,
    value,
  }));
  return [...systemRows, ...userRows];
}

function EmptyText({ children }: { children: string }) {
  return (
    <Box textAlign="center" color="inherit">
      {children}
    </Box>
  );
}

export function ObjectMetadataSection(props: ObjectSectionProps) {
  const { object } = props;
  const tagRows: TagRow[] = Object.entries(object.tags).map(([key, value]) => ({ key, value }));
  const metadataRows = toMetadataRows(object);
  // Directory buckets have no object tags
  const hasTags = !isDirectoryBucketName(props.bucketName);

  return (
    <Container
      header={
        <Header variant="h2">
          Metadata - <i>optional</i>
        </Header>
      }
    >
      <SpaceBetween size="l">
        {hasTags && (
          <Table
            variant="borderless"
            items={tagRows}
            trackBy="key"
            ariaLabels={{ tableLabel: 'Tags' }}
            columnDefinitions={[
              { id: 'key', header: 'Key', cell: (tag) => tag.key, isRowHeader: true },
              { id: 'value', header: 'Value', cell: (tag) => tag.value },
            ]}
            empty={<EmptyText>No tags associated with this resource.</EmptyText>}
            header={
              <Header
                variant="h3"
                counter={`(${tagRows.length})`}
                description="Track storage cost of other criteria by tagging your objects."
                actions={
                  <ObjectEditButton {...props} actionId="tags" settingName="Tags" editsVersions />
                }
              >
                Tags
              </Header>
            }
          />
        )}
        <Table
          variant="borderless"
          items={metadataRows}
          trackBy="key"
          ariaLabels={{ tableLabel: 'System and user-defined metadata' }}
          columnDefinitions={[
            { id: 'type', header: 'Type', cell: (row) => row.type },
            { id: 'key', header: 'Key', cell: (row) => row.key, isRowHeader: true },
            { id: 'value', header: 'Value', cell: (row) => row.value },
          ]}
          empty={<EmptyText>No metadata associated with this resource.</EmptyText>}
          header={
            <Header
              variant="h3"
              counter={`(${metadataRows.length})`}
              description={
                'System and user-defined metadata is optional information provided as a ' +
                'name-value (key-value) pair.'
              }
              actions={<ObjectEditButton {...props} actionId="metadata" settingName="metadata" />}
            >
              System and user-defined
            </Header>
          }
        />
      </SpaceBetween>
    </Container>
  );
}
