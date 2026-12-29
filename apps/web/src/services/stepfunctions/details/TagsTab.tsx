import Button from '@cloudscape-design/components/button';
import { useState } from 'react';

import { TagsTable } from '../../../components/TagsTable';
import type { StateMachineDetail } from '../stepfunctions-types';
import { ManageTagsModal } from './ManageTagsModal';

export function TagsTab({ stateMachine }: { stateMachine: StateMachineDetail }) {
  const [isEditing, setIsEditing] = useState(false);
  return (
    <>
      <TagsTable
        tags={stateMachine.tags}
        emptyDescription="There are no tags associated with this state machine."
        actions={<Button onClick={() => setIsEditing(true)}>Manage tags</Button>}
      />
      {isEditing && (
        <ManageTagsModal stateMachine={stateMachine} onDismiss={() => setIsEditing(false)} />
      )}
    </>
  );
}
