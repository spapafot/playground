import Button from '@cloudscape-design/components/button';
import { useState } from 'react';

import { TagsTable } from '../../../components/TagsTable';
import type { Ec2Tag } from '../../ec2/shared/ec2-shared-types';
import type { VpcQueryArea } from '../vpc-query-keys';
import { VpcManageTagsModal } from './VpcManageTagsModal';

interface TagsTabProps {
  resourceId: string;
  tags: readonly Ec2Tag[];
  /** VPC areas that show these tags. */
  invalidates: readonly VpcQueryArea[];
}

/** The "Tags" tab of a VPC resource, with its own "Manage tags" button. */
export function TagsTab({ resourceId, tags, invalidates }: TagsTabProps) {
  const [isManaging, setIsManaging] = useState(false);
  return (
    <>
      <TagsTable
        tags={Object.fromEntries(tags.map((tag) => [tag.key, tag.value]))}
        actions={<Button onClick={() => setIsManaging(true)}>Manage tags</Button>}
      />
      {isManaging && (
        <VpcManageTagsModal
          resourceId={resourceId}
          tags={tags}
          invalidates={invalidates}
          onDismiss={() => setIsManaging(false)}
        />
      )}
    </>
  );
}
