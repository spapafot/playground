import Button from '@cloudscape-design/components/button';
import { useState } from 'react';

import { TagsTable } from '../../../components/TagsTable';
import { cloudFrontApi } from '../cloudfront-api';
import type { DistributionDetail } from '../cloudfront-types';
import { ManageTagsModal } from '../ManageTagsModal';

export function TagsTab({ distribution }: { distribution: DistributionDetail }) {
  const [isManaging, setIsManaging] = useState(false);
  return (
    <>
      <TagsTable
        tags={distribution.tags}
        emptyDescription="No tags associated with the resource."
        actions={<Button onClick={() => setIsManaging(true)}>Manage tags</Button>}
      />
      {isManaging && (
        <ManageTagsModal
          tags={distribution.tags}
          save={(change) => cloudFrontApi.updateTags(distribution.id, change)}
          onDismiss={() => setIsManaging(false)}
        />
      )}
    </>
  );
}
