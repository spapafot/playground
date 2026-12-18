import Button from '@cloudscape-design/components/button';
import { useNavigate } from 'react-router-dom';

import { TagsTable } from '../../../components/TagsTable';
import { QueryState } from '../components/QueryState';
import { lambdaPaths } from '../lambda-paths';
import { useFunctionTags } from './function-tags-api';

/** Configuration > Tags. */
export function TagsSection({ functionName }: { functionName: string }) {
  const navigate = useNavigate();
  const query = useFunctionTags(functionName);
  return (
    <QueryState query={query} resourceLabel="tags">
      {(tags) => (
        <TagsTable
          tags={tags}
          emptyDescription="There are no tags associated with this function."
          actions={
            <Button onClick={() => navigate(lambdaPaths.manageTags(functionName))}>
              Manage tags
            </Button>
          }
        />
      )}
    </QueryState>
  );
}
