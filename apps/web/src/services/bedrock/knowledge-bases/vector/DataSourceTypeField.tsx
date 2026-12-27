import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import Tiles from '@cloudscape-design/components/tiles';

import { formatDataSourceType } from '../knowledge-bases-format';
import type { DataSourceDraft } from './data-source-form';

const LABEL = 'Choose data source type';
const DESCRIPTIONS: Record<DataSourceDraft['type'], string> = {
  S3: 'Object storage service that stores data as objects within general purpose buckets. Add up to 5 buckets as data sources.',
  CUSTOM: 'Add and delete single documents directly, without a sync.',
};
const ITEMS = (['S3', 'CUSTOM'] as const).map((type) => ({
  value: type,
  label: formatDataSourceType({ type, s3Uri: null }),
  description: DESCRIPTIONS[type],
}));

interface DataSourceTypeFieldProps {
  value: DataSourceDraft['type'];
  description?: string;
  onChange: (type: DataSourceDraft['type']) => void;
}

/** The data source type of a Knowledge Base with a vector store. */
export function DataSourceTypeField({ value, description, onChange }: DataSourceTypeFieldProps) {
  return (
    <Container
      header={
        <Header variant="h2" description={description}>
          {LABEL}
        </Header>
      }
    >
      <Tiles
        columns={3}
        ariaLabel={LABEL}
        value={value}
        items={ITEMS}
        onChange={({ detail }) => onChange(detail.value as DataSourceDraft['type'])}
      />
    </Container>
  );
}
