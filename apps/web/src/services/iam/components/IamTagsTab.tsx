import Button from '@cloudscape-design/components/button';
import Header from '@cloudscape-design/components/header';
import Table from '@cloudscape-design/components/table';
import type { UseMutationResult } from '@tanstack/react-query';
import { useState } from 'react';

import type { ApiError } from '../../../api/client';
import { EmptyState } from '../../../components/EmptyState';
import { InfoLink } from '../../../components/InfoLink';
import { EMPTY_VALUE } from '../../../config';
import { fromTagMap } from '../../../utils/tags';
import type { TagsChange } from '../iam-types';
import { ManageTagsModal } from './ManageTagsModal';

const TAGS_DESCRIPTION =
  'Tags are key-value pairs that you can add to AWS resources to help identify, organize, or ' +
  'search for resources.';

interface IamTagsTabProps {
  tags: Readonly<Record<string, string>>;
  /** For example useSetRoleTags(roleName). */
  saveTags: UseMutationResult<void, ApiError, TagsChange>;
}

/**
 * The Tags tab of roles, users and policies: the console's "Tags (n)" table with Info, its
 * description and "Manage tags". The shared TagsTable has no description or Info.
 */
export function IamTagsTab({ tags, saveTags }: IamTagsTabProps) {
  const [isModalOpen, setIsModalOpen] = useState(false);
  const rows = fromTagMap(tags);

  return (
    <>
      <Table
        items={rows}
        trackBy="key"
        header={
          <Header
            counter={`(${rows.length})`}
            info={<InfoLink topic="Tags" />}
            description={TAGS_DESCRIPTION}
            actions={<Button onClick={() => setIsModalOpen(true)}>Manage tags</Button>}
          >
            Tags
          </Header>
        }
        columnDefinitions={[
          { id: 'key', header: 'Key', cell: (tag) => tag.key, isRowHeader: true },
          { id: 'value', header: 'Value', cell: (tag) => tag.value || EMPTY_VALUE },
        ]}
        empty={<EmptyState title="No tags" description="No tags associated with the resource." />}
      />
      {isModalOpen && (
        <ManageTagsModal tags={tags} saveTags={saveTags} onDismiss={() => setIsModalOpen(false)} />
      )}
    </>
  );
}
