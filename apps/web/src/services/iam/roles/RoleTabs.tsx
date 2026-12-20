import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Tabs, { type TabsProps } from '@cloudscape-design/components/tabs';
import { useNavigate } from 'react-router-dom';

import { IamTagsTab } from '../components/IamTagsTab';
import { PermissionsPoliciesTable } from '../components/PermissionsPoliciesTable';
import { PolicyDocumentView } from '../components/PolicyDocumentView';
import { LastAccessedTab } from '../last-accessed/LastAccessedTab';
import { useTabParam } from '../components/use-tab-param';
import { iamPaths } from '../iam-paths';
import { useSetRoleTags } from '../iam-queries';
import { PermissionsBoundarySection } from '../permissions-boundary/PermissionsBoundarySection';
import { useProtectedReasons } from '../protected-entities/protected-entities';
import type { RoleDetail } from '../iam-types';
import { RevokeSessionsTab } from './RevokeSessionsTab';

const ROLE_TAB_IDS = [
  'permissions',
  'trust-relationships',
  'tags',
  'last-accessed',
  'revoke-sessions',
];

interface RoleTabProps {
  role: RoleDetail;
}

function TrustRelationshipsTab({ role, lockedReason }: RoleTabProps & { lockedReason?: string }) {
  const navigate = useNavigate();
  return (
    <Container
      header={
        <Header
          variant="h2"
          description="Entities that can assume this role under specified conditions."
          actions={
            <Button
              disabled={lockedReason !== undefined}
              disabledReason={lockedReason}
              onClick={() => navigate(iamPaths.editTrustPolicy(role.roleName))}
            >
              Edit trust policy
            </Button>
          }
        >
          Trusted entities
        </Header>
      }
    >
      <PolicyDocumentView document={role.trustPolicy} label="Trust policy" />
    </Container>
  );
}

function TagsTab({ role }: RoleTabProps) {
  const setRoleTags = useSetRoleTags(role.roleName);
  return <IamTagsTab tags={role.tags} saveTags={setRoleTags} />;
}

export function RoleTabs({ role }: RoleTabProps) {
  const [activeTabId, setActiveTabId] = useTabParam(ROLE_TAB_IDS);
  const lockedReason = useProtectedReasons().role(role);
  const tabs: TabsProps.Tab[] = [
    {
      id: 'permissions',
      label: 'Permissions',
      content: (
        <SpaceBetween size="l">
          <PermissionsPoliciesTable
            kind="role"
            name={role.roleName}
            arn={role.arn}
            description="You can attach up to 20 managed policies."
            thirdColumn="attachedEntities"
            lockedReason={lockedReason}
          />
          <PermissionsBoundarySection
            kind="role"
            name={role.roleName}
            boundaryArn={role.permissionsBoundaryArn}
            lockedReason={lockedReason}
          />
        </SpaceBetween>
      ),
    },
    {
      id: 'trust-relationships',
      label: 'Trust relationships',
      content: <TrustRelationshipsTab role={role} lockedReason={lockedReason} />,
    },
    {
      id: 'tags',
      label: `Tags (${Object.keys(role.tags).length})`,
      content: <TagsTab role={role} />,
    },
    {
      id: 'last-accessed',
      label: 'Last Accessed',
      content: <LastAccessedTab arn={role.arn} entity="role" />,
    },
    {
      id: 'revoke-sessions',
      label: 'Revoke sessions',
      content: <RevokeSessionsTab roleName={role.roleName} lockedReason={lockedReason} />,
    },
  ];

  return (
    <Tabs
      ariaLabel="Role settings"
      tabs={tabs}
      activeTabId={activeTabId}
      onChange={({ detail }) => setActiveTabId(detail.activeTabId)}
    />
  );
}
