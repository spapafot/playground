import ButtonDropdown from '@cloudscape-design/components/button-dropdown';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { ecsPaths } from '../ecs-paths';
import { ChooseClusterModal, type DeployAction } from './ChooseClusterModal';
import type { RevisionReference } from './task-definitions-queries';

const JSON_MODE = '?mode=json';

interface DeployDropdownProps {
  /** The revision to deploy; null disables the dropdown. */
  revision: RevisionReference | null;
  disabledReason?: string;
}

/** "Deploy": Create service and Run task, each after choosing the cluster. */
export function DeployDropdown({ revision, disabledReason }: DeployDropdownProps) {
  const [action, setAction] = useState<DeployAction | null>(null);
  return (
    <>
      <ButtonDropdown
        disabled={revision === null}
        disabledReason={disabledReason}
        items={[
          { id: 'create-service', text: 'Create service' },
          { id: 'run-task', text: 'Run task' },
        ]}
        onItemClick={({ detail }) => setAction(detail.id as DeployAction)}
      >
        Deploy
      </ButtonDropdown>
      {action && revision && (
        <ChooseClusterModal
          action={action}
          family={revision.family}
          revision={revision.revision}
          onDismiss={() => setAction(null)}
        />
      )}
    </>
  );
}

interface CreateRevisionDropdownProps {
  /** The revision to start from; null disables the dropdown. */
  revision: RevisionReference | null;
  variant?: 'normal' | 'primary';
}

export function CreateRevisionDropdown({
  revision,
  variant = 'normal',
}: CreateRevisionDropdownProps) {
  const navigate = useNavigate();
  return (
    <ButtonDropdown
      variant={variant}
      disabled={revision === null}
      items={[
        { id: 'form', text: 'Create new revision' },
        { id: 'json', text: 'Create new revision with JSON' },
      ]}
      onItemClick={({ detail }) => {
        if (!revision) return;
        const path = ecsPaths.createRevision(revision.family, revision.revision);
        navigate(detail.id === 'json' ? `${path}${JSON_MODE}` : path);
      }}
    >
      Create new revision
    </ButtonDropdown>
  );
}

export function CreateTaskDefinitionDropdown() {
  const navigate = useNavigate();
  return (
    <ButtonDropdown
      variant="primary"
      items={[
        { id: 'form', text: 'Create new task definition' },
        { id: 'json', text: 'Create new task definition with JSON' },
      ]}
      onItemClick={({ detail }) =>
        navigate(
          detail.id === 'json'
            ? `${ecsPaths.createTaskDefinition}${JSON_MODE}`
            : ecsPaths.createTaskDefinition,
        )
      }
    >
      Create new task definition
    </ButtonDropdown>
  );
}
