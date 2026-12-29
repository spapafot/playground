import Button from '@cloudscape-design/components/button';
import Header from '@cloudscape-design/components/header';
import Table, { type TableProps } from '@cloudscape-design/components/table';
import { useState } from 'react';

import { EmptyState } from '../../../components/EmptyState';
import { EMPTY_VALUE } from '../../../config';
import { fromTagMap, type TagDraft } from '../../../utils/tags';
import type { CertificateDetail } from '../acm-types';
import { ManageTagsModal } from './ManageTagsModal';

const TITLE = 'Tags';
const COLUMNS: TableProps.ColumnDefinition<TagDraft>[] = [
  { id: 'key', header: 'Key', cell: ({ key }) => key, isRowHeader: true },
  {
    id: 'value',
    header: 'Value',
    cell: ({ value }) => value || EMPTY_VALUE,
  },
];

/** Not the shared TagsTable, which has no place for the console's description. */
export function CertificateTags({ certificate }: { certificate: CertificateDetail }) {
  const [isEditing, setIsEditing] = useState(false);
  const tags = fromTagMap(certificate.tags);
  return (
    <>
      <Table
        items={tags}
        columnDefinitions={COLUMNS}
        trackBy="key"
        resizableColumns
        wrapLines
        ariaLabels={{ tableLabel: TITLE }}
        empty={<EmptyState title="No tags" description="No tags associated with this resource." />}
        header={
          <Header
            counter={`(${tags.length})`}
            description="A tag is a label that you assign to an AWS resource."
            actions={<Button onClick={() => setIsEditing(true)}>Manage tags</Button>}
          >
            {TITLE}
          </Header>
        }
      />
      {isEditing && (
        <ManageTagsModal certificate={certificate} onDismiss={() => setIsEditing(false)} />
      )}
    </>
  );
}
