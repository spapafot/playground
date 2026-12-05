import Button from '@cloudscape-design/components/button';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useNavigate } from 'react-router-dom';

import { rdsPaths } from '../../rds-paths';
import { DatabaseActionsMenu } from '../actions/DatabaseActionsMenu';
import { canModify, modifyPath } from '../database-actions';
import { type DatabaseTarget, targetId } from '../databases-types';

/** The detail page title with "Modify" and "Actions"; a delete returns to the list. */
export function DatabasePageHeader({ target }: { target: DatabaseTarget }) {
  const navigate = useNavigate();

  return (
    <Header
      variant="h1"
      actions={
        <SpaceBetween direction="horizontal" size="xs">
          <Button disabled={!canModify(target)} onClick={() => navigate(modifyPath(target))}>
            Modify
          </Button>
          <DatabaseActionsMenu target={target} onDeleted={() => navigate(rdsPaths.databases)} />
        </SpaceBetween>
      }
    >
      {targetId(target)}
    </Header>
  );
}
